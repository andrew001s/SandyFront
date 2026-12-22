import {
	type LocalAiConfig,
	createLocalAiObservabilityContext,
	streamLocalCompletion,
} from '@/api/localAi';
import { fetchLocalAiContext } from '@/api/localAiContext';
import {
	classifyLocalMessage,
	executeLocalOrder,
	fetchLocalStats,
	parseIntent,
} from '@/api/localOrders';
import { type AvatarReactionDecision, streamResponseGemini } from '@/api/streamGemini';
import type { AiProvider } from '@/lib/ai-provider';
import { getStoredLocalAiMode } from '@/lib/local-ai-config';
import { buildLocalBrowserPrompt } from '@/lib/localAiPrompt';
import { streamLocalBrowserAi } from '@/lib/localBrowserAi';
import { getStoredLocalBrowserModel } from '@/lib/localBrowserModels';
import { withExamples } from '@/lib/personaExamples';

const LOCAL_ACTION_CUE =
	/\b(cambia(?:r)?|pon(?:er)?|actualiza(?:r)?|activa(?:r)?|desactiva(?:r)?|habilita(?:r)?|deshabilita(?:r)?|clip|recorta(?:r)?|modo lento|solo seguidores|solo suscriptores|solo emotes)\b/i;
const LOCAL_STATS_CUE =
	/\b(stats?|estad[ií]stic\w*|viewers?|espectadores?|seguidores?|suscriptores?|subs|bits|donaciones?|raids?)\b/i;

function mayBeLocalActionOrStats(message: string): boolean {
	return LOCAL_ACTION_CUE.test(message) || LOCAL_STATS_CUE.test(message);
}

export type AiStreamRequest = {
	permanentMemory?: boolean;
	provider: AiProvider;
	message: string;
	local?: LocalAiConfig;
	signal?: AbortSignal;
	event?: string;
	source?: 'microphone' | 'chat' | 'autonomous';
	onReaction?: (decision: AvatarReactionDecision) => void;
	onLocalStatus?: (detail: string) => void;
	onContextFetched?: (durationMs: number) => void;
	onFirstToken?: (durationMs: number) => void;
};

/**
 * Devuelve la respuesta del motor de IA como flujo de deltas de texto.
 *
 * Gemini y OpenRouter se resuelven en el backend, que ya inyecta prompts,
 * personalidad e historial, y de paso clasifica el mensaje para ejecutar las
 * órdenes del stream. El modelo local se llama directo desde aquí —así el
 * streaming es nativo y sin saltos intermedios—, de modo que esos dos pasos que
 * el navegador no puede hacer solo se piden al backend: los prompts por un lado
 * y la ejecución de la orden por otro.
 */
export async function* streamAiResponse(request: AiStreamRequest): AsyncGenerator<string> {
	const requestStartedAt = performance.now();
	let firstTokenReported = false;
	const trackFirstToken = async function* (stream: AsyncIterable<string>) {
		for await (const delta of stream) {
			if (!firstTokenReported) {
				firstTokenReported = true;
				request.onFirstToken?.(performance.now() - requestStartedAt);
			}
			yield delta;
		}
	};
	if (request.provider === 'local') {
		const spontaneous = request.source === 'autonomous';
		const voice =
			request.permanentMemory && request.source === 'microphone' ? request.message : undefined;
		if (getStoredLocalAiMode() === 'webgpu') {
			request.onLocalStatus?.('Obteniendo contexto de Sandy…');
			let context: Awaited<ReturnType<typeof fetchLocalAiContext>>;
			const contextStartedAt = performance.now();
			try {
				context = await fetchLocalAiContext(request.signal, voice, spontaneous, request.event);
				request.onContextFetched?.(performance.now() - contextStartedAt);
			} catch (error) {
				if (request.signal?.aborted) throw error;
				throw new Error(
					'No se pudo cargar la personalidad desde SandyCore. Revisa la conexión y vuelve a intentarlo.',
					{ cause: error },
				);
			}
			if (!context.systemPrompt.trim()) {
				if (spontaneous) return;
				throw new Error(
					'SandyCore devolvió el contexto de personalidad vacío. Guarda de nuevo la personalidad en Configuración.',
				);
			}

			let systemPrompt = withExamples(
				context.systemPrompt,
				request.message,
				context.examples,
				'webgpu',
			);
			let message = request.message;
			const modelId = getStoredLocalBrowserModel();
			if (
				!spontaneous &&
				request.source !== 'microphone' &&
				mayBeLocalActionOrStats(request.message)
			) {
				request.onLocalStatus?.('Revisando si el mensaje pide una acción del canal…');
				let classification = '';
				try {
					for await (const delta of streamLocalBrowserAi(
						buildLocalBrowserPrompt(context.prompts.assist, 'structured'),
						request.message,
						request.signal,
						request.onLocalStatus,
						modelId,
						'strict',
						context.stop,
					)) {
						classification += delta;
						if (classification.length > 600) break;
					}
				} catch (error) {
					if (request.signal?.aborted) throw error;
					console.error('No se pudo clasificar la petición del modelo WebGPU:', error);
				}

				const intent = parseIntent(classification);
				if (intent.type === 'orden') {
					const executed = await executeLocalOrder(intent, request.signal);
					if (!executed) {
						throw new Error('SandyCore no pudo aplicar esa acción al canal.');
					}
					systemPrompt = context.prompts.vtuber || context.systemPrompt;
				} else if (intent.type === 'statistics') {
					message = await fetchLocalStats(request.signal);
					if (!message.trim()) {
						throw new Error('SandyCore no devolvió estadísticas actuales del canal.');
					}
					systemPrompt = context.prompts.statistics || context.systemPrompt;
				}
			}

			yield* trackFirstToken(
				streamLocalBrowserAi(
					buildLocalBrowserPrompt(systemPrompt, request.source === 'microphone' ? 'voice' : 'chat'),
					message,
					request.signal,
					request.onLocalStatus,
					modelId,
					request.source === 'microphone' ? 'voice' : 'chat',
					context.stop,
				),
			);
			return;
		}

		if (!request.local?.baseUrl) {
			throw new Error('Falta la URL del modelo local');
		}

		// Si el backend no responde, se sigue adelante sin personaje antes que
		// dejar al usuario sin respuesta.
		let contexto = null;
		const contextStartedAt = performance.now();
		try {
			contexto = await fetchLocalAiContext(request.signal, voice, spontaneous, request.event);
			request.onContextFetched?.(performance.now() - contextStartedAt);
		} catch (error) {
			if (spontaneous) throw error;
			console.error('No se pudo cargar la personalidad para el modelo local:', error);
		}

		let systemPrompt = contexto?.systemPrompt ?? '';
		if (spontaneous && !systemPrompt.trim()) return;
		let entrada = request.message;
		const observability = createLocalAiObservabilityContext();

		// Mismo paso que el backend hace con Gemini y OpenRouter: decidir si el
		// creador está pidiendo cambiar algo del canal en vez de charlando.
		const intencion =
			spontaneous || request.source === 'microphone'
				? { type: 'interaccion' as const }
				: await classifyLocalMessage(
						request.local,
						request.message,
						contexto?.prompts.assist ?? '',
						request.signal,
						observability,
					);

		if (intencion.type === 'orden') {
			// Si la orden no se aplica, el error sube: es preferible a que la
			// VTuber diga que cambió el título cuando no ha cambiado nada.
			const executed = await executeLocalOrder(intencion, request.signal);
			if (!executed) throw new Error('SandyCore no pudo aplicar esa acción al canal.');
			systemPrompt = contexto?.prompts.vtuber || systemPrompt;
		} else if (intencion.type === 'statistics') {
			entrada = await fetchLocalStats(request.signal);
			if (!entrada.trim())
				throw new Error('SandyCore no devolvió estadísticas actuales del canal.');
			systemPrompt = contexto?.prompts.statistics || systemPrompt;
		}

		yield* trackFirstToken(
			streamLocalCompletion(request.local, {
				message: entrada,
				systemPrompt:
					intencion.type === 'statistics'
						? systemPrompt
						: withExamples(systemPrompt, entrada, contexto?.examples, 'api'),
				signal: request.signal,
				observability,
			}),
		);
		return;
	}

	yield* trackFirstToken(
		streamResponseGemini(
			request.message,
			request.signal,
			request.onReaction,
			request.source,
			request.event,
		),
	);
}
