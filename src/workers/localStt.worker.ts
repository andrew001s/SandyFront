/// <reference lib="webworker" />

import { pipeline } from '@huggingface/transformers';

type Status = 'loading' | 'ready' | 'transcribing' | 'error';
type WorkerRequest = {
	id: number;
} & ({ type: 'prepare' } | { type: 'transcribe'; audio: Float32Array; language: string });
type LocalTranscriber = {
	(audio: Float32Array, options: { language: string; task: string }): Promise<{ text: string }>;
	dispose?: () => Promise<void> | void;
};

let transcriberPromise: Promise<LocalTranscriber> | null = null;
let activeDevice: 'webgpu' | 'wasm' | null = null;
let transcriptionQueue: Promise<void> = Promise.resolve();

const postStatus = (status: Status, detail?: string) =>
	self.postMessage({ type: 'status', status, detail });

async function loadTranscriber() {
	if (transcriberPromise) return transcriberPromise;

	transcriberPromise = (async () => {
		const supportsWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
		const options = {
			progress_callback: (progress: { status?: string; file?: string; progress?: number }) => {
				if (progress.status === 'progress') {
					const percent = Math.round(progress.progress ?? 0);
					postStatus(
						'loading',
						percent > 0 ? `Descargando modelo: ${percent}%` : 'Descargando modelo…',
					);
				}
			},
		};

		if (supportsWebGpu) {
			try {
				const pipelineInstance = await pipeline(
					'automatic-speech-recognition',
					'onnx-community/whisper-tiny',
					{ ...options, device: 'webgpu', dtype: 'q4' },
				);
				activeDevice = 'webgpu';
				return pipelineInstance as unknown as LocalTranscriber;
			} catch {
				postStatus('loading', 'WebGPU no disponible; cambiando a CPU…');
			}
		}

		const pipelineInstance = await pipeline(
			'automatic-speech-recognition',
			'onnx-community/whisper-tiny',
			{ ...options, device: 'wasm', dtype: 'q8' },
		);
		activeDevice = 'wasm';
		return pipelineInstance as unknown as LocalTranscriber;
	})().catch((error) => {
		transcriberPromise = null;
		throw error;
	});

	return transcriberPromise;
}

async function transcribeWithFallback(audio: Float32Array, language: string) {
	let transcriber = await loadTranscriber();
	const options = {
		language: language.startsWith('es') ? 'spanish' : language.split('-')[0],
		task: 'transcribe',
	};
	try {
		return await transcriber(audio, options);
	} catch (error) {
		if (activeDevice !== 'webgpu') throw error;
		if (typeof transcriber.dispose === 'function') await transcriber.dispose();
		transcriberPromise = null;
		activeDevice = null;
		postStatus('loading', 'WebGPU falló; cambiando a CPU…');
		transcriber = await loadTranscriber();
		return transcriber(audio, options);
	}
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
	const request = event.data;
	const { id } = request;
	if (request.type === 'prepare') {
		try {
			postStatus('loading', 'Preparando Whisper local antes de hablar…');
			await loadTranscriber();
			postStatus(
				'ready',
				activeDevice === 'webgpu' ? 'Whisper local · WebGPU' : 'Whisper local · CPU',
			);
			self.postMessage({ type: 'result', id, text: '' });
		} catch (error) {
			postStatus(
				'error',
				error instanceof Error ? error.message : 'Falló la carga de Whisper local.',
			);
			self.postMessage({
				type: 'result',
				id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
		return;
	}
	transcriptionQueue = transcriptionQueue.then(async () => {
		try {
			const { audio, language } = request;
			postStatus('loading', 'Preparando transcripción local…');
			await loadTranscriber();
			postStatus(
				'transcribing',
				activeDevice === 'webgpu' ? 'Transcribiendo con WebGPU…' : 'Transcribiendo en CPU…',
			);
			const result = await transcribeWithFallback(audio, language);
			postStatus(
				'ready',
				activeDevice === 'webgpu' ? 'Whisper local · WebGPU' : 'Whisper local · CPU',
			);
			self.postMessage({ type: 'result', id, text: result.text });
		} catch (error) {
			postStatus('error', error instanceof Error ? error.message : 'Falló la transcripción local.');
			self.postMessage({
				type: 'result',
				id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	});
};
