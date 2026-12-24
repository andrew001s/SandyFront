'use client';

import { fetchStreamToken } from '@/api/streamToken';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useMessages } from '@/context/MessagesContext';
import { useAvatar } from '@/hooks/useAvatar';
import { useVoiceErrorReporter } from '@/hooks/useVoiceErrorReporter';
import { getAiErrorMessage } from '@/lib/ai-errors';
import { getStoredAiProvider } from '@/lib/ai-provider';
import { vrmManager } from '@/lib/avatar/vrmManager';
import { beginConversation, streamActivity } from '@/lib/conversationActivity';
import { trackAiResponseSucceeded } from '@/lib/posthog-activation';
import { singleChunkStream, speakTextStream, speechDeduplicator } from '@/lib/speechPipeline';
import { getStoredTtsProvider } from '@/lib/tts-provider';
import type { AvatarBackendPayload } from '@/lib/vtsAvatarPayload';
import { useAuth } from '@clerk/nextjs';
import posthog from 'posthog-js';
import { type MutableRefObject, useCallback, useEffect, useRef } from 'react';
import { toast } from 'sonner';

type StreamEventPayload = AvatarBackendPayload & {
	client_id?: number;
	trigger?: string;
	source?: string;
	data?: Record<string, unknown>;
};

type StreamEventName = 'speech' | 'reaction' | 'system' | 'avatar_trigger';

// La voz de chat usa 6. Ordenar solo el audio pendiente.
const tikTokVoicePriority = new Map([
	['tiktok_subscription_batch', 11],
	['tiktok_subscription', 10],
	['tiktok_gift', 9],
	['tiktok_follow', 8],
	['tiktok_share', 7],
	['tiktok_like', 5],
]);

const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
const RECONNECT_BASE_DELAY_MS = 1500;
const RECONNECT_MAX_DELAY_MS = 15000;
const MAX_PROCESSED_MESSAGES = 500;

function trimProcessedMessages(ref: MutableRefObject<Set<string>>) {
	while (ref.current.size > MAX_PROCESSED_MESSAGES) {
		const oldest = ref.current.values().next().value as string | undefined;
		if (!oldest) {
			break;
		}
		ref.current.delete(oldest);
	}
}

const StreamChat = () => {
	const processedMessages = useRef<Set<string>>(new Set());
	const streamRef = useRef<EventSource | null>(null);
	const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const reconnectAttemptRef = useRef(0);
	const isMountedRef = useRef(false);
	const { addMessage } = useMessages();
	const addMessageRef = useRef(addMessage);
	const { settings } = useAppSettings();
	const { getToken, isLoaded, isSignedIn } = useAuth();
	const { sendAvatarPayload, connect, connected, connecting } = useAvatar();

	useEffect(() => {
		addMessageRef.current = addMessage;
	}, [addMessage]);

	const pushSystemMessage = useCallback((content: string) => {
		addMessageRef.current({
			type: 'system',
			content,
			timestamp: new Date().toISOString(),
		});
	}, []);

	const forwardToAvatar = useCallback(
		async (payload: AvatarBackendPayload) => {
			if (!connected && !connecting) {
				try {
					await connect();
				} catch (error) {
					console.error('No se pudo conectar el avatar automáticamente:', error);
				}
			}

			await sendAvatarPayload(payload);
		},
		[connect, connected, connecting, sendAvatarPayload],
	);

	const { report: reportVoiceError, reset: resetVoiceErrors } = useVoiceErrorReporter();

	const queueVoice = useCallback(
		async (
			text: string,
			trackAiSuccess = false,
			priority = 6,
			tiktokReaction?: 'social' | 'support',
		) => {
			if (settings?.feature_flags?.voice_replies === false) {
				return;
			}
			resetVoiceErrors();
			const ttsProvider = getStoredTtsProvider();
			let ttsGenerationMs = 0;
			// El backend manda la respuesta ya completa, pero trocearla en frases
			// permite empezar a sonar tras sintetizar la primera en vez de esperar
			// al audio de todo el texto.
			await speakTextStream(singleChunkStream(text), {
				priority,
				tiktokReaction,
				fish: {
					apiKey: settings?.fish_audio_key ?? '',
					voiceId: settings?.voice_id ?? '',
				},
				onSynthesisDuration: (durationMs) => {
					ttsGenerationMs += durationMs;
				},
				onSegmentError: (segment, error) => reportVoiceError(segment, error, ttsProvider),
			});
			if (trackAiSuccess) {
				trackAiResponseSucceeded(
					text,
					getStoredAiProvider() ?? settings?.ai_provider ?? 'unknown',
					'voice',
					'chat',
					{ ttsGenerationMs, ttsProvider },
				);
			}
		},
		[
			settings?.feature_flags?.voice_replies,
			settings?.fish_audio_key,
			settings?.voice_id,
			settings?.ai_provider,
			reportVoiceError,
			resetVoiceErrors,
		],
	);

	// El stream SSE no se puede reabrir cada vez que cambia un callback: mientras
	// se cierra y se pide un token nuevo, los mensajes que empuje el backend se
	// pierden (SSE no reenvía lo perdido). `connected`/`connecting` de VTube Studio
	// cambian varias veces al cargar la página, así que estos dos viajan por ref y
	// el efecto solo depende de la sesión de Clerk.
	const forwardToAvatarRef = useRef(forwardToAvatar);
	const queueVoiceRef = useRef(queueVoice);

	useEffect(() => {
		forwardToAvatarRef.current = forwardToAvatar;
		queueVoiceRef.current = queueVoice;
	}, [forwardToAvatar, queueVoice]);

	useEffect(() => {
		isMountedRef.current = true;

		const clearReconnectTimer = () => {
			if (reconnectTimerRef.current) {
				clearTimeout(reconnectTimerRef.current);
				reconnectTimerRef.current = null;
			}
		};

		const pendingTurns = new Map<string, () => void>();
		const releaseAll = () => {
			for (const release of pendingTurns.values()) release();
			pendingTurns.clear();
		};
		const closeStream = () => {
			releaseAll();
			clearReconnectTimer();
			streamRef.current?.close();
			streamRef.current = null;
		};

		const scheduleReconnect = (reason: string) => {
			if (!isMountedRef.current || reconnectTimerRef.current) {
				return;
			}

			reconnectAttemptRef.current += 1;
			const attempt = reconnectAttemptRef.current;
			const delay = Math.min(
				RECONNECT_MAX_DELAY_MS,
				RECONNECT_BASE_DELAY_MS * 2 ** Math.min(attempt - 1, 4),
			);

			pushSystemMessage(
				`⚠️ Stream caído (${reason}). Reintentando en ${Math.round(delay / 1000)}s...`,
			);

			reconnectTimerRef.current = setTimeout(() => {
				reconnectTimerRef.current = null;
				void openStream();
			}, delay);
		};

		const handleStreamPayload = async (eventName: StreamEventName, rawData: string) => {
			try {
				const parsedData = JSON.parse(rawData) as StreamEventPayload;
				const normalizedType = String(parsedData.type ?? eventName).toLowerCase();
				const speechText = parsedData.text ?? parsedData.response ?? parsedData.message ?? '';
				const reactionText =
					parsedData.text ??
					parsedData.message ??
					parsedData.response ??
					parsedData.expression ??
					parsedData.emotion ??
					'';
				const messageKey =
					parsedData.id ?? parsedData.metadata?.messageId ?? speechText ?? reactionText ?? rawData;

				if (processedMessages.current.has(messageKey)) {
					return;
				}

				streamActivity(normalizedType);
				if (normalizedType === 'speech') {
					if (!speechText) {
						return;
					}

					processedMessages.current.add(messageKey);
					trimProcessedMessages(processedMessages);
					const isAiChatSpeech =
						parsedData.metadata?.source === 'eventsub' &&
						parsedData.metadata?.eventKind === 'speech';

					// Evitar síntesis duplicada y mensajes repetidos en chat si el streaming
					// de Dictaphone o IA local ya está reproduciendo o reprodujo esta frase recientemente
					const isDuplicateSpeech = speechDeduplicator.isDuplicateOrRecent(speechText);

					if (!isDuplicateSpeech) {
						addMessageRef.current({
							type: 'chat',
							content: speechText,
							timestamp: parsedData.timestamp || new Date().toISOString(),
						});
					}

					void forwardToAvatarRef.current({
						...parsedData,
						type: 'speech',
						text: speechText,
					});

					if (!isDuplicateSpeech) {
						queueVoiceRef.current(speechText, isAiChatSpeech).catch((error) => {
							processedMessages.current.delete(messageKey);
							console.error('Error al procesar el audio:', error);
						});
					} else if (isAiChatSpeech) {
						trackAiResponseSucceeded(
							speechText,
							getStoredAiProvider() ?? settings?.ai_provider ?? 'unknown',
							'voice',
							'chat',
						);
					}
					return;
				}

				if (normalizedType === 'reaction') {
					const priority = tikTokVoicePriority.get(parsedData.metadata?.source ?? '');
					if (
						priority !== undefined &&
						parsedData.metadata?.voice_enabled === true &&
						reactionText
					) {
						void queueVoiceRef
							.current(reactionText, false, priority, priority >= 9 ? 'support' : 'social')
							.catch(() => {
								processedMessages.current.delete(messageKey);
								toast.error('No se pudo reproducir el agradecimiento de TikTok.');
							});
					}
					processedMessages.current.add(messageKey);
					trimProcessedMessages(processedMessages);
					addMessageRef.current({
						type: 'reaction',
						content: reactionText || 'Reacción recibida',
						timestamp: parsedData.timestamp || new Date().toISOString(),
					});

					void forwardToAvatarRef.current({
						...parsedData,
						type: 'reaction',
						text: reactionText || parsedData.text,
					});
					return;
				}

				if (normalizedType === 'avatar_trigger') {
					const { source, data, id, trigger } = parsedData;
					if (
						trigger === 'chat_message' &&
						id &&
						(source === 'tiktok' ||
							source === 'twitch' ||
							source === 'kick' ||
							source === 'youtube') &&
						typeof data?.user === 'string' &&
						data.user.trim() &&
						typeof data.message === 'string' &&
						data.message.trim()
					) {
						addMessageRef.current({
							type: 'viewer',
							id,
							source,
							user: data.user,
							content: data.message,
							timestamp: parsedData.timestamp || new Date().toISOString(),
						});
					}
					processedMessages.current.add(messageKey);
					trimProcessedMessages(processedMessages);
					vrmManager.handleAvatarTrigger(
						parsedData as StreamEventPayload & {
							trigger?: string;
							data?: Record<string, unknown>;
						},
					);
					return;
				}

				if (normalizedType === 'system') {
					processedMessages.current.add(messageKey);
					trimProcessedMessages(processedMessages);
					let message = reactionText || 'Evento del sistema recibido';
					const aiError = parsedData.metadata?.error;
					if (
						parsedData.metadata?.source === 'ai_error' &&
						aiError !== null &&
						typeof aiError === 'object' &&
						'code' in aiError &&
						typeof aiError.code === 'string'
					) {
						const provider =
							'provider' in aiError && typeof aiError.provider === 'string'
								? aiError.provider
								: null;
						message = getAiErrorMessage({ payload: { code: aiError.code, provider } });
						toast.error(message, { id: `ai-error-${provider ?? 'unknown'}-${aiError.code}` });
						try {
							posthog.capture('ai_request_failed', {
								code: aiError.code,
								provider: provider ?? getStoredAiProvider() ?? settings?.ai_provider ?? 'unknown',
								mode: 'voice',
								interaction_type: 'chat',
							});
						} catch {
							// Reporting must not interrupt the incoming stream message.
						}
					}
					addMessageRef.current({
						type: 'system',
						content: message,
						timestamp: parsedData.timestamp || new Date().toISOString(),
					});
				}
			} catch (error) {
				console.error(`No se pudo procesar el evento ${eventName}:`, error);
			}
		};

		const attachStreamListeners = (eventSource: EventSource) => {
			eventSource.addEventListener('conversation_activity', (event) => {
				if (streamRef.current !== eventSource) return;
				const { id, active } = JSON.parse((event as MessageEvent<string>).data);
				if (active && !pendingTurns.has(id)) {
					const end = beginConversation();
					const release = () => {
						clearTimeout(timeout);
						pendingTurns.delete(id);
						end();
					};
					const timeout = setTimeout(release, 300000);
					pendingTurns.set(id, release);
				} else if (!active) pendingTurns.get(id)?.();
			});
			const listeners: Array<{
				event: StreamEventName;
				handler: (event: MessageEvent<string>) => void;
			}> = [
				{
					event: 'speech',
					handler: (event) => {
						void handleStreamPayload('speech', event.data);
					},
				},
				{
					event: 'reaction',
					handler: (event) => {
						void handleStreamPayload('reaction', event.data);
					},
				},
				{
					event: 'avatar_trigger',
					handler: (event) => {
						void handleStreamPayload('avatar_trigger', event.data);
					},
				},
				{
					event: 'system',
					handler: (event) => {
						void handleStreamPayload('system', event.data);
					},
				},
			];

			for (const { event, handler } of listeners) {
				eventSource.addEventListener(event, handler);
			}

			eventSource.onopen = () => {
				reconnectAttemptRef.current = 0;
				pushSystemMessage('🟢 Conectado al stream SSE');
			};

			eventSource.onerror = () => {
				if (streamRef.current !== eventSource) {
					return;
				}

				releaseAll();
				eventSource.close();
				streamRef.current = null;
				scheduleReconnect('error');
			};
		};

		const openStream = async () => {
			if (!isLoaded || !isSignedIn) {
				pushSystemMessage('Esperando sesión de Clerk para abrir el stream...');
				return;
			}

			try {
				closeStream();

				const clerkToken = await getToken();
				if (!clerkToken) {
					throw new Error('No se pudo obtener el token de Clerk');
				}

				// Token fresco en cada intento: el backend solo lo valida al abrir la conexión.
				const { token } = await fetchStreamToken({ token: clerkToken });

				const eventSource = new EventSource(
					`${backendUrl}/stream?token=${encodeURIComponent(token)}`,
				);

				streamRef.current = eventSource;
				attachStreamListeners(eventSource);
			} catch (error) {
				const message = error instanceof Error ? error.message : 'Error desconocido';
				pushSystemMessage(`No se pudo abrir el stream: ${message}`);
				scheduleReconnect('fetch');
			}
		};

		void openStream();

		return () => {
			releaseAll();
			isMountedRef.current = false;
			if (reconnectTimerRef.current) {
				clearTimeout(reconnectTimerRef.current);
				reconnectTimerRef.current = null;
			}
			streamRef.current?.close();
			streamRef.current = null;
		};
	}, [getToken, isLoaded, isSignedIn, pushSystemMessage, settings?.ai_provider]);

	return null;
};

export default StreamChat;
