import { getVoiceEdge } from '@/api/fetchEdgeTts';
import { type FishAudioConfig, getVoiceSandy } from '@/api/fetchFishAudio';
import { getVoiceLocal } from '@/api/fetchLocalTts';
import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import { createSentenceChunker } from '@/lib/sentenceChunker';
import { speechDeduplicator } from '@/lib/speechDeduplicator';
import { cleanSpeechText } from '@/lib/speechText';
import {
	type EdgeTtsConfig,
	type LocalTtsConfig,
	type TtsProvider,
	getStoredEdgeTtsConfig,
	getStoredLocalTtsConfig,
	getStoredTtsProvider,
} from '@/lib/tts-provider';

export type SpeechPipelineOptions = {
	priority?: number;
	tiktokReaction?: 'social' | 'support';
	fastVoiceStart?: boolean;
	provider?: TtsProvider;
	fish?: FishAudioConfig;
	edge?: EdgeTtsConfig;
	local?: LocalTtsConfig;
	/** Se llama con cada segmento en cuanto se corta, antes de sintetizarlo. */
	onSegment?: (segment: string) => void;
	onSegmentError?: (segment: string, error: unknown) => void;
	/** Tiempo desde el inicio hasta el final de la generación completa de texto. */
	onTextComplete?: (text: string, durationMs: number) => void;
	/** Informa el tiempo acumulado de cada solicitud de síntesis, incluso si falla. */
	onSynthesisDuration?: (durationMs: number) => void;
	/** Tiempo de reloj desde la primera síntesis hasta que terminan todos los segmentos. */
	onSynthesisComplete?: (durationMs: number) => void;
	/** Se llama al iniciar la primera reproducción de audio de esta respuesta. */
	onFirstAudioStarted?: () => void;
	signal?: AbortSignal;
	/** Peticiones de TTS simultáneas. Más alto no acelera y arriesga rate limit. */
	concurrency?: number;
};

/** Semáforo mínimo para no disparar una petición por cada frase a la vez. */
const createLimiter = (limit: number) => {
	let active = 0;
	const waiting: (() => void)[] = [];

	const release = () => {
		active--;
		waiting.shift()?.();
	};

	return async <T>(task: () => Promise<T>): Promise<T> => {
		if (active >= limit) {
			await new Promise<void>((resolve) => waiting.push(resolve));
		}
		active++;
		try {
			return await task();
		} finally {
			release();
		}
	};
};

/**
 * Limpia asteriscos de rol (*sonríe*, **negrita**), enlaces y marcas markdown
 * para que los motores TTS lean el texto con naturalidad y sin deletrear símbolos.
 */
export function cleanSegmentForSpeech(text: string): string {
	return cleanSpeechText(text)
		.replace(/\*\*([^*]+)\*\*/g, '$1')
		.replace(/\*([^*]+)\*/g, '$1')
		.replace(/__([^_]+)__/g, '$1')
		.replace(/_([^_]+)_/g, '$1')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Determina si el texto tiene contenido pronunciable (letras o números).
 * Evita llamadas estériles a TTS para signos aislados como "...", "---" o emojis.
 */
export function hasSpeakableContent(text: string): boolean {
	return /[\p{L}\p{N}]/u.test(text);
}

/**
 * Consume un flujo de texto y va encolando audio a medida que se completan frases.
 *
 * La síntesis de cada segmento arranca en cuanto el segmento existe (en paralelo,
 * hasta `concurrency`), pero el encolado se serializa con una cadena de promesas
 * para que la reproducción respete el orden del texto aunque una petición termine
 * antes que la anterior.
 *
 * Devuelve el texto completo, para poder registrarlo en el chat.
 */
export async function speakTextStream(
	stream: AsyncIterable<string>,
	options: SpeechPipelineOptions,
): Promise<string> {
	const {
		provider,
		fish,
		edge,
		local,
		onSegment,
		onSegmentError,
		onTextComplete,
		onSynthesisDuration,
		onSynthesisComplete,
		onFirstAudioStarted,
		signal,
		concurrency = 2,
	} = options;

	const effectiveProvider: TtsProvider = provider ?? getStoredTtsProvider();
	const edgeConfig = edge ?? getStoredEdgeTtsConfig();
	const localConfig = local ?? getStoredLocalTtsConfig();
	const chunker = createSentenceChunker(
		options.fastVoiceStart ? { firstMinLength: 5, firstSoftLength: 12, firstMaxLength: 44 } : {},
	);
	const queue = AudioQueueManager.getInstance();
	const sessionSignal = queue.beginSpeechSession();
	// Todos los fragmentos de una reacción comparten el mismo cupo.
	const reaction = options.tiktokReaction
		? { kind: options.tiktokReaction, createdAt: performance.now() }
		: undefined;
	const sessionController = new AbortController();
	const abortSession = () => sessionController.abort();
	if (signal?.aborted || sessionSignal.aborted) abortSession();
	else {
		signal?.addEventListener('abort', abortSession, { once: true });
		sessionSignal.addEventListener('abort', abortSession, { once: true });
	}
	const pipelineSignal = sessionController.signal;
	const limit = createLimiter(concurrency);

	let fullText = '';
	let chain: Promise<void> = Promise.resolve();
	let firstAudioReported = false;
	let firstSynthesisStartedAt: number | undefined;

	const synthesizeAudio = async (text: string): Promise<Blob | null> => {
		const cleaned = cleanSegmentForSpeech(text);
		if (!hasSpeakableContent(cleaned)) {
			return null;
		}

		const startedAt = performance.now();
		firstSynthesisStartedAt ??= startedAt;
		try {
			switch (effectiveProvider) {
				case 'edge_tts':
					return await getVoiceEdge(cleaned, edgeConfig, { signal: pipelineSignal });
				case 'local_tts':
					return await getVoiceLocal(cleaned, localConfig, { signal: pipelineSignal });
				case 'fish_audio':
					if (!fish?.apiKey || !fish?.voiceId) {
						throw new Error('Faltan las credenciales de Fish Audio');
					}
					return await getVoiceSandy(cleaned, fish, { latency: 'low', signal: pipelineSignal });
				default:
					return await getVoiceEdge(cleaned, edgeConfig, { signal: pipelineSignal });
			}
		} finally {
			try {
				onSynthesisDuration?.(performance.now() - startedAt);
			} catch {
				// Analytics observers must not turn successful synthesis into a failure.
			}
		}
	};

	const enqueueSegment = (segment: string) => {
		if (speechDeduplicator.checkAndRecord(segment)) {
			return;
		}

		onSegment?.(segment);

		const synthesis = limit(() => synthesizeAudio(segment)).catch((error) => {
			if (!pipelineSignal.aborted) onSegmentError?.(segment, error);
			return null;
		});

		chain = chain.then(async () => {
			if (pipelineSignal.aborted) return;
			const blob = await synthesis;
			if (blob && blob.size > 0 && !pipelineSignal.aborted) {
				await queue.addToQueue(
					blob,
					cleanSegmentForSpeech(segment),
					sessionSignal,
					() => {
						if (firstAudioReported) return;
						firstAudioReported = true;
						onFirstAudioStarted?.();
					},
					options.priority,
					reaction,
				);
			}
		});
	};

	const llmStartedAt = performance.now();
	try {
		for await (const delta of stream) {
			if (pipelineSignal.aborted) break;
			fullText += delta;
			for (const segment of chunker.push(delta)) {
				enqueueSegment(segment);
			}
		}

		const tail = chunker.flush();
		if (tail && !pipelineSignal.aborted) {
			enqueueSegment(tail);
		}
		const cleanFullText = cleanSpeechText(fullText);
		onTextComplete?.(cleanFullText, performance.now() - llmStartedAt);

		await chain;
		if (firstSynthesisStartedAt !== undefined) {
			onSynthesisComplete?.(performance.now() - firstSynthesisStartedAt);
		}
		if (fullText) {
			speechDeduplicator.record(cleanFullText);
		}
		return cleanFullText;
	} finally {
		signal?.removeEventListener('abort', abortSession);
		sessionSignal.removeEventListener('abort', abortSession);
		queue.endSpeechSession(sessionSignal);
	}
}

/** Adaptador para proveedores que devuelven la respuesta completa de una vez. */
export async function* singleChunkStream(text: string): AsyncGenerator<string> {
	yield text;
}

export { speechDeduplicator, normalizeSpeechText } from '@/lib/speechDeduplicator';
