// components/Speech/Dictaphone.client.tsx
'use client';

import { sendTaskResult } from '@/api/aiRelay';
import { streamAiResponse } from '@/api/aiResponse';
import { VoiceSetupDialog } from '@/components/Speech/VoiceSetupDialog';
import { Button } from '@/components/ui/button';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useMessages } from '@/context/MessagesContext';
import { useAvatar } from '@/hooks/useAvatar';
import { useServiceStatus } from '@/hooks/useServiceStatus';
import { useVoiceErrorReporter } from '@/hooks/useVoiceErrorReporter';
import { getAiErrorCode, getAiErrorMessage } from '@/lib/ai-errors';
import { getStoredAiProvider } from '@/lib/ai-provider';
import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import { beginConversation, streamActivity } from '@/lib/conversationActivity';
import {
	getStoredLocalAiMode,
	isBrowserWebGpuAvailable,
	resolveLocalAiSettings,
} from '@/lib/local-ai-config';
import { createLocalSpeechDetector } from '@/lib/localSpeechDetector';
import { LocalSttClient, type LocalSttStatus } from '@/lib/localSttClient';
import { trackAiResponseSucceeded, trackAiVoicePhase } from '@/lib/posthog-activation';
import { speakTextStream } from '@/lib/speechPipeline';
import { cleanSpeechText } from '@/lib/speechText';
import { getStoredSttProvider } from '@/lib/stt-provider';
import { getStoredTtsProvider } from '@/lib/tts-provider';
import { cn } from '@/lib/utils';
import { type VoiceRequirement, getMissingVoiceRequirements } from '@/lib/voice-requirements';
import { Mic } from 'lucide-react';
import posthog from 'posthog-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import SpeechRecognition, { useSpeechRecognition } from 'react-speech-recognition';
import { toast } from 'sonner';
import { ThinkingOrb } from 'thinking-orbs';
import { createSpeechServicesPonyfill } from 'web-speech-cognitive-services';
import SwitchComponent from '../SwitchComponent/Switch';
import { TypingAnimation } from '../magicui/typing-animation';

// El reconocimiento de react-speech-recognition es un singleton de módulo, así que
// la intención del usuario también: si fuera un ref del componente se perdería al
// navegar fuera de /home y volver.
let shouldListen = false;

const Dictaphone = ({ variant = 'bar' }: { variant?: 'bar' | 'tile' } = {}) => {
	const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
	const transcriptRef = useRef('');
	const isSendingRef = useRef(false);
	const turnControllerRef = useRef<AbortController | null>(null);
	const turnGenerationRef = useRef(0);
	const speechDetectedRef = useRef(false);
	const localVadRef = useRef<Awaited<ReturnType<typeof createLocalSpeechDetector>> | null>(null);
	const localSttRef = useRef<LocalSttClient | null>(null);
	const localSttGenerationRef = useRef(0);
	const onLocalAudioRef = useRef<(audio: Float32Array) => void>(() => undefined);
	const vadInitRef = useRef<Promise<void> | null>(null);
	const vadGenerationRef = useRef(0);
	const { addMessage } = useMessages();
	const { sendAvatarPayload } = useAvatar();
	const { settings, isLoading } = useAppSettings();
	// El estado sale del backend, no de StatusContext: ese booleano vive en
	// localStorage y lo escribe también la conexión de Twitch, así que estaba en
	// true con el servicio parado y dejaba encender el micrófono.
	const {
		isRunning: serviceRunning,
		hasLoaded: serviceLoaded,
		hasError: serviceError,
		refresh: refreshService,
	} = useServiceStatus();
	const { report: reportVoiceError, reset: resetVoiceErrors } = useVoiceErrorReporter();
	const effectiveSttProvider = getStoredSttProvider() ?? settings?.stt_provider ?? 'azure';
	const sttProviderRef = useRef(effectiveSttProvider);
	sttProviderRef.current = effectiveSttProvider;
	const effectiveAiProvider = getStoredAiProvider() ?? settings?.ai_provider ?? 'gemini';
	// Espejo en estado de `shouldListen`: el módulo conserva la intención entre
	// montajes, pero React necesita un estado para repintar el icono.
	const [micEnabled, setMicEnabled] = useState(shouldListen);
	const [missingRequirements, setMissingRequirements] = useState<VoiceRequirement[]>([]);
	const [isSetupDialogOpen, setIsSetupDialogOpen] = useState(false);
	const [localSttStatus, setLocalSttStatus] = useState<LocalSttStatus>('ready');
	const [localSttDetail, setLocalSttDetail] = useState('Whisper local');
	const [localTranscript, setLocalTranscript] = useState('');

	useEffect(() => {
		if (effectiveSttProvider === 'browser') {
			(
				SpeechRecognition as typeof SpeechRecognition & { removePolyfill: () => void }
			).removePolyfill();
			return;
		}

		if (effectiveSttProvider === 'local') {
			void SpeechRecognition.stopListening();
			return;
		}

		if (!settings?.azure_speech_key || !settings?.azure_region) {
			return;
		}

		const initSpeechRecognition = () => {
			const { SpeechRecognition: AzureSpeechRecognition } = createSpeechServicesPonyfill({
				credentials: {
					region: settings.azure_region,
					subscriptionKey: settings.azure_speech_key,
				},
			});

			SpeechRecognition.applyPolyfill(AzureSpeechRecognition);
		};

		initSpeechRecognition();
	}, [effectiveSttProvider, settings?.azure_region, settings?.azure_speech_key]);

	const {
		transcript,
		interimTranscript,
		resetTranscript,
		browserSupportsSpeechRecognition,
		listening,
	} = useSpeechRecognition({
		commands: [
			{
				command: '*',
				callback: () => {
					resetSilenceTimer();
				},
			},
		],
	});

	// El temporizador lee el transcript desde un ref para no quedarse con el
	// valor capturado en el render que lo programó.
	useEffect(() => {
		transcriptRef.current = transcript;
	}, [transcript]);

	const interruptCurrentTurn = useCallback(() => {
		if (!isSendingRef.current && !turnControllerRef.current) return;
		turnGenerationRef.current += 1;
		turnControllerRef.current?.abort();
		turnControllerRef.current = null;
		isSendingRef.current = false;
		AudioQueueManager.getInstance().clearQueue();
	}, []);

	const voiceDone = useRef<(() => void) | null>(null);
	const finishVoice = useCallback(() => {
		voiceDone.current?.();
		voiceDone.current = null;
	}, []);
	const stopSpeechOnVoice = useCallback(() => {
		voiceDone.current ??= beginConversation();
		const audioQueue = AudioQueueManager.getInstance();
		if (isSendingRef.current || turnControllerRef.current) {
			interruptCurrentTurn();
		} else if (audioQueue.isSpeechActive()) {
			audioQueue.clearQueue();
		}
	}, [interruptCurrentTurn]);

	const stopLocalVad = useCallback(() => {
		finishVoice();
		vadGenerationRef.current += 1;
		const detector = localVadRef.current;
		localVadRef.current = null;
		vadInitRef.current = null;
		if (detector)
			void detector
				.destroy()
				.catch((error) => console.error('No se pudo cerrar VAD local:', error));
	}, [finishVoice]);

	const ensureLocalSttClient = useCallback(() => {
		if (!localSttRef.current) {
			localSttRef.current = new LocalSttClient((status, detail) => {
				setLocalSttStatus(status);
				if (detail) setLocalSttDetail(detail);
			});
		}
		return localSttRef.current;
	}, []);

	const startLocalVad = useCallback(() => {
		if (localVadRef.current || vadInitRef.current) return;
		const generation = ++vadGenerationRef.current;
		if (effectiveSttProvider === 'local') {
			setLocalSttStatus('loading');
			setLocalSttDetail('Preparando Whisper local…');
			const prepareStartedAt = performance.now();
			void ensureLocalSttClient()
				.prepare()
				.then(() => {
					trackAiVoicePhase('whisper_prepare', performance.now() - prepareStartedAt, 'whisper');
				})
				.catch((error: unknown) => {
					if (generation !== vadGenerationRef.current) return;
					console.error('No se pudo preparar Whisper local:', error);
					setLocalSttStatus('error');
					setLocalSttDetail(
						error instanceof Error
							? error.message
							: 'No se pudo preparar Whisper local. Revisa la conexión e inténtalo de nuevo.',
					);
				});
		}
		vadInitRef.current = (async () => {
			let detector: Awaited<ReturnType<typeof createLocalSpeechDetector>> | null = null;
			try {
				detector = await createLocalSpeechDetector(
					stopSpeechOnVoice,
					(audio) => {
						finishVoice();
						if (sttProviderRef.current === 'local') onLocalAudioRef.current(audio);
					},
					finishVoice,
				);
				if (generation !== vadGenerationRef.current) {
					await detector.destroy();
					return;
				}
				localVadRef.current = detector;
				await detector.start();
			} catch (error) {
				if (detector) await detector.destroy().catch(() => undefined);
				if (generation === vadGenerationRef.current) {
					console.error('VAD local no disponible; se mantiene la detección del STT:', error);
					if (effectiveSttProvider === 'local') {
						setLocalSttStatus('error');
						setLocalSttDetail(
							'No se pudo activar el micrófono local. Revisa los permisos del navegador.',
						);
					}
				}
			} finally {
				if (generation === vadGenerationRef.current) vadInitRef.current = null;
			}
		})();
	}, [effectiveSttProvider, ensureLocalSttClient, stopSpeechOnVoice, finishVoice]);

	// Corta TTS y generación en cuanto aparece una hipótesis parcial del STT;
	// no espera a que la frase se finalice ni a que venza el debounce de silencio.
	useEffect(() => {
		if ((interimTranscript ?? '').trim()) {
			if (!speechDetectedRef.current) stopSpeechOnVoice();
			speechDetectedRef.current = true;
		} else {
			if (speechDetectedRef.current) finishVoice();
			speechDetectedRef.current = false;
		}
	}, [interimTranscript, stopSpeechOnVoice, finishVoice]);

	const sendTranscript = useCallback(
		async (recognizedText?: string) => {
			const pending = (recognizedText ?? transcriptRef.current).trim();
			if (!pending || isSendingRef.current) {
				return;
			}

			// Se limpia ANTES de enviar: si la petición falla, el texto no puede
			// quedarse pegado y reenviarse acumulado en el siguiente intento.
			// Con `continuous: true` el transcript se acumula hasta que se resetea.
			const endConversation = beginConversation();
			isSendingRef.current = true;
			const turnGeneration = turnGenerationRef.current;
			const turnController = new AbortController();
			turnControllerRef.current = turnController;
			resetTranscript();
			transcriptRef.current = '';
			setLocalTranscript('');

			resetVoiceErrors();
			const vtuberName = settings?.persona_profile?.name?.trim() || 'Sandy';
			let reactionEmotionTask: Promise<boolean> | null = null;
			const saveLocalConversation = async (response: string) => {
				if (
					effectiveAiProvider !== 'local' ||
					settings?.conversation_memory_enabled === false ||
					!response.trim()
				) {
					return;
				}
				// El modelo sigue infiriendo en el navegador; el backend solo guarda
				// el turno para que el siguiente contexto local pueda recordarlo.
				try {
					await sendTaskResult(pending, response);
				} catch (error: unknown) {
					console.error('No se pudo guardar el turno de voz local:', error);
				}
			};

			try {
				addMessage({
					type: 'transcription',
					content: `Transcripción: ${pending}`,
					timestamp: new Date().toISOString(),
				});

				const localAi = resolveLocalAiSettings(settings ?? null);
				const interactionStartedAt = performance.now();
				let llmLatencyMs: number | undefined;
				let ttsGenerationMs = 0;
				let firstAudioTracked = false;
				const ttsProvider = getStoredTtsProvider();
				const stream = streamAiResponse({
					permanentMemory: settings?.long_memory?.enabled,
					provider: getStoredAiProvider() ?? settings?.ai_provider ?? 'gemini',
					message: pending,
					source: 'microphone',
					signal: turnController.signal,
					local: { baseUrl: localAi.baseUrl, model: localAi.model },
					onContextFetched: (durationMs) =>
						trackAiVoicePhase('context_fetch', durationMs, effectiveAiProvider),
					onFirstToken: (durationMs) => {
						llmLatencyMs = durationMs;
						trackAiVoicePhase('llm_first_token', durationMs, effectiveAiProvider);
					},
					onReaction: ({ reaction, emotion }) => {
						reactionEmotionTask = sendAvatarPayload({
							type: 'reaction',
							reaction,
							emotion: emotion ?? undefined,
						});
					},
				});

				if (settings?.feature_flags?.voice_replies === false) {
					// Sin voz no hay nada que trocear: se consume el flujo y se vuelca a texto.
					let text = '';
					for await (const delta of stream) {
						if (llmLatencyMs === undefined) {
							llmLatencyMs = performance.now() - interactionStartedAt;
							trackAiVoicePhase('llm_first_token', llmLatencyMs, effectiveAiProvider);
						}
						text += delta;
					}
					text = cleanSpeechText(text);
					llmLatencyMs ??= performance.now() - interactionStartedAt;
					trackAiResponseSucceeded(text, effectiveAiProvider, 'text', 'microphone', {
						llmLatencyMs,
						totalLatencyMs: llmLatencyMs,
					});
					addMessage({
						type: 'transcription',
						content: `${vtuberName}: ${text}`,
						timestamp: new Date().toISOString(),
					});
					await saveLocalConversation(text);
					return;
				}

				// El audio de cada frase se pide en cuanto la frase está completa, sin
				// esperar al final de la respuesta. Con el modelo local esto arranca la
				// voz mientras el modelo sigue generando.
				const fullText = await speakTextStream(stream, {
					priority: 10,
					fastVoiceStart: effectiveAiProvider === 'local' && getStoredLocalAiMode() === 'webgpu',
					signal: turnController.signal,
					fish: {
						apiKey: settings?.fish_audio_key ?? '',
						voiceId: settings?.voice_id ?? '',
					},
					onTextComplete: (_text, durationMs) => {
						llmLatencyMs = durationMs;
					},
					onSynthesisDuration: (durationMs) => {
						ttsGenerationMs += durationMs;
					},
					onSynthesisComplete: (durationMs) =>
						trackAiVoicePhase('tts_generation', durationMs, ttsProvider),
					onFirstAudioStarted: () => {
						if (firstAudioTracked) return;
						firstAudioTracked = true;
						trackAiVoicePhase(
							'tts_first_audio',
							performance.now() - interactionStartedAt,
							ttsProvider,
						);
					},
					onSegmentError: (segment, error) => reportVoiceError(segment, error, ttsProvider),
				});

				// Éxito de generación de texto; un fallo de TTS se reporta por separado.
				trackAiResponseSucceeded(fullText, effectiveAiProvider, 'voice', 'microphone', {
					llmLatencyMs,
					ttsGenerationMs,
					totalLatencyMs: performance.now() - interactionStartedAt,
					ttsProvider,
				});
				addMessage({
					type: 'transcription',
					content: `${vtuberName}: ${fullText}`,
					timestamp: new Date().toISOString(),
				});
				await saveLocalConversation(fullText);
			} catch (error) {
				if (turnController.signal.aborted) return;
				console.error('Error al obtener respuesta de audio:', error);
				// El backend devuelve un código estable; el texto sale del catálogo
				// local para que el usuario sepa qué hacer, no solo que falló.
				const responseError =
					error && typeof error === 'object' && 'response' in error
						? (error as { response?: { data?: { error?: { message?: string } } } }).response?.data
								?.error?.message
						: undefined;
				const detail = responseError || (error instanceof Error ? error.message : String(error));
				if (effectiveAiProvider === 'local') {
					const visibleDetail = detail.slice(0, 220);
					toast.error(`La IA local no pudo responder: ${visibleDetail}`);
				} else {
					toast.error(getAiErrorMessage(error));
				}
				posthog.capture('ai_request_failed', {
					code: getAiErrorCode(error),
					provider: effectiveAiProvider,
					mode: settings?.feature_flags?.voice_replies === false ? 'text' : 'voice',
					interaction_type: 'microphone',
				});
			} finally {
				endConversation();
				if (reactionEmotionTask) {
					await Promise.resolve(reactionEmotionTask).catch((error) => {
						console.error('No se pudo procesar la expresión de reacción:', error);
					});
				}
				if (turnGenerationRef.current === turnGeneration) {
					isSendingRef.current = false;
					turnControllerRef.current = null;
				}
			}
		},
		[
			addMessage,
			resetTranscript,
			settings,
			effectiveAiProvider,
			reportVoiceError,
			resetVoiceErrors,
			sendAvatarPayload,
		],
	);

	const transcribeLocalAudio = useCallback(
		async (audio: Float32Array) => {
			if (localSttStatus === 'error') return;
			const generation = localSttGenerationRef.current;
			const client = ensureLocalSttClient();
			try {
				const transcriptionStartedAt = performance.now();
				const recognized = (await client.transcribe(audio, settings?.language || 'es-ES')).trim();
				trackAiVoicePhase(
					'stt_transcription',
					performance.now() - transcriptionStartedAt,
					'whisper',
				);
				if (!recognized) return;
				setLocalTranscript(recognized);
				transcriptRef.current = recognized;
				await sendTranscript(recognized);
			} catch (error) {
				if (generation !== localSttGenerationRef.current) return;
				console.error('Falló la transcripción local:', error);
				setLocalSttStatus('error');
				setLocalSttDetail(
					'No se pudo transcribir localmente. Revisa la conexión para descargar Whisper.',
				);
				toast.error('No se pudo transcribir con Whisper local');
			}
		},
		[ensureLocalSttClient, localSttStatus, sendTranscript, settings?.language],
	);
	onLocalAudioRef.current = transcribeLocalAudio;

	// El handle vive en un ref, no en estado: resetSilenceTimer se dispara en
	// cada palabra reconocida, mucho más rápido de lo que React re-renderiza.
	// Leyendo el handle desde estado se limpiaba uno ya cancelado y quedaban
	// varios temporizadores vivos, cada uno con su propia petición.
	const resetSilenceTimer = useCallback(() => {
		streamActivity('microphone');
		if (silenceTimerRef.current) {
			clearTimeout(silenceTimerRef.current);
		}
		silenceTimerRef.current = setTimeout(() => {
			silenceTimerRef.current = null;
			void sendTranscript();
		}, 750);
	}, [sendTranscript]);

	useEffect(() => {
		return () => {
			localSttGenerationRef.current += 1;
			if (silenceTimerRef.current) {
				clearTimeout(silenceTimerRef.current);
			}
			stopLocalVad();
			localSttRef.current?.destroy();
			localSttRef.current = null;
		};
	}, [stopLocalVad]);

	const startListening = useCallback(() => {
		if (effectiveSttProvider === 'local') return;
		return SpeechRecognition.startListening({
			continuous: true,
			language: settings?.language || 'es-ES',
		});
	}, [effectiveSttProvider, settings?.language]);

	// Cuando la pestaña pasa a segundo plano el navegador corta el reconocimiento.
	// react-speech-recognition intenta reiniciarlo solo, pero si ese `start()` falla
	// (Chrome lo rechaza en pestañas ocultas) se traga el error y deja su estado
	// interno en `listening = false` SIN avisar a los suscriptores: la UI se queda
	// en "Escuchando" y `stopListening()` tampoco hace nada, porque internamente ya
	// no está escuchando. De ahí que solo se recuperara recargando.
	//
	// La intención del usuario se guarda aparte y se vuelve a llamar a
	// startListening(), que es idempotente: si de verdad está escuchando no hace
	// nada, y si no, arranca y reemite el estado, resincronizando la UI.
	const setListenIntent = useCallback((next: boolean) => {
		shouldListen = next;
		setMicEnabled(next);
	}, []);

	const resumeListeningIfNeeded = useCallback(() => {
		if (
			!shouldListen ||
			document.visibilityState !== 'visible' ||
			effectiveSttProvider === 'local'
		) {
			return;
		}
		void startListening();
	}, [effectiveSttProvider, startListening]);

	useEffect(() => {
		if (shouldListen && effectiveSttProvider !== 'local') void startListening();
		if (effectiveSttProvider !== 'local') {
			localSttGenerationRef.current += 1;
			localSttRef.current?.destroy();
			localSttRef.current = null;
			setLocalSttStatus('ready');
			setLocalSttDetail('Whisper local');
		}
	}, [effectiveSttProvider, startListening]);

	useEffect(() => {
		if (micEnabled && serviceRunning) {
			startLocalVad();
		} else {
			stopLocalVad();
			localSttGenerationRef.current += 1;
			localSttRef.current?.destroy();
			localSttRef.current = null;
			setLocalSttStatus('ready');
			setLocalSttDetail('Whisper local');
		}
	}, [micEnabled, serviceRunning, startLocalVad, stopLocalVad]);

	useEffect(() => {
		document.addEventListener('visibilitychange', resumeListeningIfNeeded);
		const watchdog = window.setInterval(resumeListeningIfNeeded, 5000);

		return () => {
			document.removeEventListener('visibilitychange', resumeListeningIfNeeded);
			window.clearInterval(watchdog);
		};
	}, [resumeListeningIfNeeded]);

	// Si el servicio se detiene, el micrófono no puede quedarse escuchando:
	// seguiría transcribiendo y disparando peticiones sin nadie que responda.
	useEffect(() => {
		// Solo con una respuesta confirmada del backend. Mientras carga, o si la
		// consulta falla, `serviceRunning` es false sin que el servicio se haya
		// parado: apagar ahí cortaría el micrófono en mitad de un directo por un
		// corte de red.
		if (serviceLoaded && !serviceError && !serviceRunning && micEnabled) {
			stopLocalVad();
			localSttGenerationRef.current += 1;
			SpeechRecognition.stopListening();
			resetTranscript();
			setMicEnabled(false);
		}
	}, [serviceRunning, serviceLoaded, serviceError, micEnabled, resetTranscript, stopLocalVad]);

	const handleSpeechToggle = async (checked: boolean) => {
		// Apagar siempre debe funcionar: la validación solo aplica al encender,
		// para no dejar el micrófono atrapado si la configuración cambia mientras escucha.
		if (checked) {
			// El micrófono solo activa el reconocimiento de voz; sin el servicio
			// de VTuber en marcha no hay nada que responda, así que no arranca.
			// Se pregunta al backend AHORA en vez de mirar el último sondeo: entre
			// uno y otro pasan 30 segundos, y arrancar el servicio y pulsar aquí
			// seguido entra de lleno en esa ventana. Con el valor viejo el aviso
			// salía justo al revés de la realidad.
			const estado = await refreshService();
			if (!estado?.running) {
				toast.error('Inicia el servicio de VTuber antes de activar el micrófono');
				return;
			}

			if (isLoading) {
				toast.info('Cargando tu configuración, espera un momento...');
				return;
			}

			const missing = getMissingVoiceRequirements({
				settings,
				aiProvider: effectiveAiProvider,
				localAi: resolveLocalAiSettings(settings ?? null),
				sttProvider: effectiveSttProvider,
				browserSupportsSpeechRecognition,
				localAiMode: getStoredLocalAiMode(),
				browserSupportsWebGpu: isBrowserWebGpuAvailable(),
			});

			if (missing.length > 0) {
				setMissingRequirements(missing);
				setIsSetupDialogOpen(true);
				posthog.capture('voice_setup_incomplete', {
					missing: missing.map((requirement) => requirement.id),
					provider: effectiveSttProvider,
				});
				return;
			}

			setListenIntent(true);
			startLocalVad();
			if (effectiveSttProvider !== 'local') void startListening();
			posthog.capture('voice_recognition_toggled', {
				enabled: true,
				provider: effectiveSttProvider,
			});
			toast.success('Reconocimiento de voz activado');
		} else {
			localSttGenerationRef.current += 1;
			if (silenceTimerRef.current) {
				clearTimeout(silenceTimerRef.current);
				silenceTimerRef.current = null;
			}
			interruptCurrentTurn();
			stopLocalVad();
			setListenIntent(false);
			void SpeechRecognition.stopListening();
			setLocalTranscript('');
			posthog.capture('voice_recognition_toggled', {
				enabled: false,
				provider: effectiveSttProvider,
			});
			resetTranscript();
			toast.error('Reconocimiento de voz desactivado');
		}
	};

	if (variant === 'tile') {
		const isListening =
			micEnabled && (effectiveSttProvider === 'local' ? localSttStatus !== 'error' : listening);
		const pillTone = !micEnabled
			? 'border-border bg-background text-muted-foreground'
			: isListening
				? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
				: 'border-amber-500/30 bg-amber-500/10 text-amber-500';

		return (
			<>
				<div
					className={cn(
						'group relative flex h-full min-h-[200px] flex-col justify-between rounded-xl border p-5 transition-all duration-200',
						micEnabled
							? 'border-primary/40 bg-card shadow-xs'
							: 'border-border bg-card hover:border-primary/30',
					)}
				>
					<div>
						<div className='flex items-center justify-between'>
							<div
								className={cn(
									'flex size-10 items-center justify-center rounded-lg border transition-colors',
									micEnabled
										? 'border-primary/40 bg-primary/10 text-primary'
										: 'border-border bg-background text-muted-foreground',
								)}
							>
								{micEnabled ? (
									<ThinkingOrb state='listening' size={64} speed={0.55} />
								) : (
									<Mic className='size-5' />
								)}
							</div>
							<span
								className={cn(
									'flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
									pillTone,
								)}
							>
								<span
									className={cn(
										'size-1.5 rounded-full',
										!micEnabled
											? 'bg-muted-foreground/60'
											: isListening
												? 'animate-pulse bg-emerald-400'
												: 'bg-amber-500',
									)}
								/>
								{!micEnabled ? 'Inactivo' : isListening ? 'Escuchando' : 'Reconectando'}
							</span>
						</div>

						<div className='mt-4'>
							<h3 className='font-display font-semibold text-base text-foreground'>
								Micrófono de Entrada
							</h3>
							<p className='mt-1 font-sans text-muted-foreground text-xs leading-relaxed'>
								{micEnabled
									? isListening
										? 'Escuchando tu voz... di algo en directo para hablar con tu VTuber.'
										: 'Reanudando el reconocimiento de audio...'
									: effectiveSttProvider !== 'browser' || browserSupportsSpeechRecognition
										? 'Activa el micrófono para hablar con tu VTuber por voz en tu stream.'
										: 'Tu navegador no tiene soporte para reconocimiento de voz.'}
							</p>
						</div>
					</div>

					<div className='mt-5'>
						<Button
							type='button'
							onClick={() => handleSpeechToggle(!micEnabled)}
							disabled={effectiveSttProvider === 'browser' && !browserSupportsSpeechRecognition}
							className={cn(
								'h-9 w-full rounded-lg font-sans font-semibold text-xs transition-all',
								micEnabled
									? 'border border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground'
									: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
							)}
						>
							<Mic size={14} />
							<span>{micEnabled ? 'Desactivar micrófono' : 'Activar micrófono'}</span>
						</Button>
					</div>
				</div>
				<VoiceSetupDialog
					open={isSetupDialogOpen}
					onOpenChange={setIsSetupDialogOpen}
					requirements={missingRequirements}
				/>
			</>
		);
	}

	if (effectiveSttProvider === 'browser' && !browserSupportsSpeechRecognition) {
		return null;
	}

	if (isLoading) {
		return <p>Cargando reconocimiento de voz...</p>;
	}

	return (
		<>
			<div className='flex w-full flex-col gap-2 pt-4'>
				<div className='flex items-center gap-3 rounded-2xl border border-border/60 bg-card/70 px-4 py-3 backdrop-blur-sm'>
					<Mic size={18} className='text-violet-600 dark:text-[#A78BFA]' />
					<span className='font-medium text-sm'>Reconocimiento de Voz</span>
					<div className='ml-auto'>
						<SwitchComponent checked={micEnabled} onCheckedChange={handleSpeechToggle} />
					</div>
				</div>
				{(effectiveSttProvider === 'local' ? localTranscript : transcript) && (
					<div className='flex flex-row gap-2 rounded-2xl border border-[#8B5CF6]/20 bg-card px-3 py-2 text-card-foreground'>
						<span className='shrink-0 text-muted-foreground'>Transcripción:</span>
						<TypingAnimation className='font-normal text-base text-foreground'>
							{effectiveSttProvider === 'local' ? localTranscript : transcript}
						</TypingAnimation>
					</div>
				)}
				{effectiveSttProvider === 'local' && micEnabled && (
					<p className='px-2 text-muted-foreground text-xs'>{localSttDetail}</p>
				)}
			</div>
			<VoiceSetupDialog
				open={isSetupDialogOpen}
				onOpenChange={setIsSetupDialogOpen}
				requirements={missingRequirements}
			/>
		</>
	);
};

export default Dictaphone;
