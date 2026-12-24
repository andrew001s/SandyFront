/// <reference lib="webworker" />

import { LOCAL_BROWSER_MODELS } from '@/lib/localBrowserModels';
import { ModelRegistry, TextStreamer, env, pipeline } from '@huggingface/transformers';

// La inferencia local comparte recursos con el renderizado del avatar. Mantén
// WASM en un solo hilo y prefiere una GPU eficiente para no competir tanto con WebGL.
const wasmBackend = env.backends.onnx.wasm;
if (wasmBackend) wasmBackend.numThreads = 1;
const webGpuBackend = env.backends.onnx.webgpu;
if (webGpuBackend) webGpuBackend.powerPreference = 'low-power';

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
type LocalBrowserGenerationMode = 'chat' | 'voice' | 'strict';
type RequestMessage =
	| {
			type: 'generate';
			id: number;
			messages: ChatMessage[];
			modelId: string;
			generationMode: LocalBrowserGenerationMode;
	  }
	| { type: 'prepare'; id: number; modelId: string }
	| { type: 'cancel-prepare'; id: number }
	| { type: 'cache-status'; id: number }
	| { type: 'clear-cache'; id: number; modelIds: string[] }
	| { type: 'abort'; id: number };
type LocalGenerator = {
	(
		messages: ChatMessage[],
		options: Record<string, unknown>,
	): Promise<Array<{ generated_text: ChatMessage[] | string }>>;
	tokenizer: ConstructorParameters<typeof TextStreamer>[0];
	constructor: unknown;
	dispose?: () => Promise<void>;
};

let generatorPromise: Promise<LocalGenerator> | null = null;
let generatorModelId: string | null = null;
let warmedModelId: string | null = null;
const runtimeDeviceByModel = new Map<string, 'webgpu' | 'wasm'>();
let loadChain: Promise<void> = Promise.resolve();
const controllers = new Map<number, AbortController>();
const preparationControllers = new Map<number, AbortController>();
const requestQueue: Array<Extract<RequestMessage, { type: 'generate' }>> = [];
const queueIdleWaiters: Array<() => void> = [];
let processingQueue = false;

function waitForQueueToIdle(): Promise<void> {
	if (!processingQueue && requestQueue.length === 0) return Promise.resolve();
	return new Promise((resolve) => queueIdleWaiters.push(resolve));
}

const postStatus = (id: number, detail: string) => self.postMessage({ type: 'status', id, detail });

function formatModelRuntimeError(error: unknown, modelId: string): string {
	const message = error instanceof Error ? error.message : String(error);
	if (
		!/(out of memory|failed to allocate|allocation failed|not enough memory|memory limit)/i.test(
			message,
		)
	) {
		return message;
	}
	const currentModel = LOCAL_BROWSER_MODELS.find((model) => model.id === modelId);
	const smallerModels = LOCAL_BROWSER_MODELS.filter((model) =>
		['onnx-community/Qwen3-0.6B-ONNX', 'onnx-community/Qwen2.5-0.5B-Instruct'].includes(model.id),
	).map((model) => model.name);
	return `No alcanzó la memoria disponible para ${currentModel?.name ?? 'este modelo'}. Prueba un modelo más pequeño (${smallerModels.join(' o ')}) o cierra otras aplicaciones que usen la GPU.`;
}

function formatTransferSize(bytes: number): string {
	const gigabytes = bytes / 1024 ** 3;
	return gigabytes >= 1 ? `${gigabytes.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

function combineAbortSignals(...signals: Array<AbortSignal | undefined>) {
	const controller = new AbortController();
	const cleanups: Array<() => void> = [];
	for (const signal of signals) {
		if (!signal) continue;
		if (signal.aborted) {
			controller.abort(signal.reason);
			break;
		}
		const abort = () => controller.abort(signal.reason);
		signal.addEventListener('abort', abort, { once: true });
		cleanups.push(() => signal.removeEventListener('abort', abort));
	}
	return {
		signal: controller.signal,
		dispose: () => {
			for (const cleanup of cleanups) cleanup();
		},
	};
}

async function withAbortableFetch<T>(
	signal: AbortSignal | undefined,
	action: () => Promise<T>,
): Promise<T> {
	if (!signal) return action();
	const originalFetch = env.fetch;
	env.fetch = (input, init = {}) => {
		const combined = combineAbortSignals(signal, init.signal as AbortSignal | undefined);
		return originalFetch(input, { ...init, signal: combined.signal }).finally(combined.dispose);
	};
	try {
		return await action();
	} finally {
		env.fetch = originalFetch;
	}
}

async function createGenerator(
	id: number,
	modelId: string,
	signal?: AbortSignal,
): Promise<LocalGenerator> {
	const model = LOCAL_BROWSER_MODELS.find((candidate) => candidate.id === modelId);
	if (!model) throw new Error('El modelo de navegador seleccionado no está disponible.');
	runtimeDeviceByModel.delete(modelId);
	postStatus(id, 'Preparando el modelo local…');
	let hasAggregateProgress = false;
	const progress = {
		progress_callback: (info: {
			status?: string;
			progress?: number;
			loaded?: number;
			total?: number;
		}) => {
			if (info.status === 'progress_total') hasAggregateProgress = true;
			if (
				info.status === 'progress_total' ||
				(info.status === 'progress' && !hasAggregateProgress)
			) {
				const percent = Math.round(info.progress ?? 0);
				const transfer =
					info.loaded !== undefined && info.total !== undefined && info.total > 0
						? ` · ${formatTransferSize(info.loaded)} / ${formatTransferSize(info.total)}`
						: '';
				postStatus(
					id,
					percent > 0
						? `Descargando modelo local: ${percent}%${transfer}`
						: `Descargando modelo local…${transfer}`,
				);
			}
		},
	};
	return withAbortableFetch(signal, async () => {
		if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
			try {
				const instance = await pipeline('text-generation', modelId, {
					...progress,
					device: 'webgpu',
					dtype: model.dtype,
				});
				runtimeDeviceByModel.set(modelId, 'webgpu');
				return instance as unknown as LocalGenerator;
			} catch (error) {
				if (signal?.aborted) throw error;
				if (model.webGpuOnly) {
					const formattedError = formatModelRuntimeError(error, modelId);
					const originalMessage = error instanceof Error ? error.message : String(error);
					throw new Error(
						formattedError !== originalMessage
							? formattedError
							: 'Este modelo requiere una GPU compatible con WebGPU y no pudo iniciarse.',
						{
							cause: error,
						},
					);
				}
				postStatus(id, 'WebGPU no pudo iniciar; probando CPU/WASM…');
			}
		}
		if (model.webGpuOnly) {
			throw new Error(
				'Este modelo requiere WebGPU. Prueba con Gemma o Qwen si tu navegador no lo admite.',
			);
		}
		const instance = await pipeline('text-generation', modelId, {
			...progress,
			device: 'wasm',
			dtype: model.dtype,
		});
		runtimeDeviceByModel.set(modelId, 'wasm');
		return instance as unknown as LocalGenerator;
	});
}

async function loadGenerator(
	id: number,
	modelId: string,
	signal?: AbortSignal,
): Promise<LocalGenerator> {
	let resolveLoad: (() => void) | undefined;
	const previousLoad = loadChain;
	loadChain = new Promise<void>((resolve) => {
		resolveLoad = resolve;
	});
	await previousLoad;
	try {
		if (signal?.aborted) throw new DOMException('Model preparation cancelled', 'AbortError');
		let generator: LocalGenerator;
		if (generatorModelId === modelId && generatorPromise) {
			generator = await generatorPromise;
		} else {
			const previousModelId = generatorModelId;
			if (generatorPromise) {
				try {
					const previousGenerator = await generatorPromise;
					await previousGenerator.dispose?.();
				} catch {
					// Aunque falle la liberación, intenta cargar el modelo elegido.
				}
			}
			if (previousModelId) runtimeDeviceByModel.delete(previousModelId);
			generatorPromise = null;
			generatorModelId = modelId;
			warmedModelId = null;
			const load = createGenerator(id, modelId, signal);
			generatorPromise = load;
			try {
				generator = await load;
			} catch (error) {
				if (generatorModelId === modelId && generatorPromise === load) {
					generatorPromise = null;
					generatorModelId = null;
				}
				throw new Error(formatModelRuntimeError(error, modelId), { cause: error });
			}
		}

		if (warmedModelId !== modelId) {
			postStatus(id, 'Optimizando el modelo para la primera respuesta…');
			try {
				await generator([{ role: 'user', content: 'ok' }], {
					max_new_tokens: 1,
					do_sample: false,
					signal,
				});
			} catch (error) {
				if (signal?.aborted) {
					await generator.dispose?.();
					if (generatorModelId === modelId) {
						generatorPromise = null;
						generatorModelId = null;
						warmedModelId = null;
						runtimeDeviceByModel.delete(modelId);
					}
					throw error;
				}
				// La optimización es opcional; si falla, el primer mensaje intenta generar normalmente.
				postStatus(id, 'Modelo cargado; se omitió la optimización inicial.');
			}
			warmedModelId = modelId;
		}
		if (signal?.aborted) {
			await generator.dispose?.();
			if (generatorModelId === modelId) {
				generatorPromise = null;
				generatorModelId = null;
				warmedModelId = null;
				runtimeDeviceByModel.delete(modelId);
			}
			throw new DOMException('Model preparation cancelled', 'AbortError');
		}
		return generator;
	} finally {
		resolveLoad?.();
	}
}

async function processQueue(): Promise<void> {
	if (processingQueue) return;
	processingQueue = true;
	try {
		while (requestQueue.length > 0) {
			const request = requestQueue.shift();
			if (!request) continue;
			const controller = controllers.get(request.id);
			if (!controller) continue;
			if (controller.signal.aborted) {
				self.postMessage({ type: 'done', id: request.id });
				controllers.delete(request.id);
				continue;
			}
			try {
				const generator = await loadGenerator(request.id, request.modelId);
				const model = LOCAL_BROWSER_MODELS.find(({ id }) => id === request.modelId);
				if (controller.signal.aborted) throw new DOMException('Generation stopped', 'AbortError');
				postStatus(request.id, 'Generando respuesta…');
				let streamedText = '';
				const streamer = new TextStreamer(generator.tokenizer, {
					skip_prompt: true,
					skip_special_tokens: true,
					callback_function: (text: string) => {
						if (text && !controller.signal.aborted) {
							streamedText += text;
							self.postMessage({ type: 'delta', id: request.id, text });
						}
					},
				});
				const result = await generator(request.messages, {
					...(model?.disableThinking
						? { tokenizer_encode_kwargs: { enable_thinking: false } }
						: {}),
					max_new_tokens:
						request.generationMode === 'strict'
							? 112
							: request.generationMode === 'voice'
								? 96
								: 144,
					do_sample: request.generationMode !== 'strict',
					...(request.generationMode === 'strict'
						? { repetition_penalty: 1.05 }
						: request.generationMode === 'voice'
							? {
									temperature: 0.58,
									top_p: 0.86,
									top_k: 40,
									repetition_penalty: 1.1,
								}
							: {
									temperature: 0.68,
									top_p: 0.9,
									top_k: 40,
									repetition_penalty: 1.08,
								}),
					streamer,
					signal: controller.signal,
				});
				if (!controller.signal.aborted) {
					const generatedText = result[0]?.generated_text;
					const finalText =
						typeof generatedText === 'string'
							? generatedText
							: (generatedText?.at(-1)?.content ?? '');
					if (!streamedText.trim() && finalText.trim()) {
						self.postMessage({ type: 'delta', id: request.id, text: finalText });
						streamedText = finalText;
					}
					if (!streamedText.trim()) {
						throw new Error('El modelo local terminó sin generar texto.');
					}
					postStatus(request.id, 'Respuesta local lista.');
				}
				self.postMessage({ type: 'done', id: request.id });
			} catch (error) {
				self.postMessage({
					type: controller.signal.aborted ? 'done' : 'error',
					id: request.id,
					message: formatModelRuntimeError(error, request.modelId),
				});
			} finally {
				controllers.delete(request.id);
			}
		}
	} finally {
		processingQueue = false;
		if (requestQueue.length > 0) {
			void processQueue();
		} else {
			for (const resolve of queueIdleWaiters.splice(0)) resolve();
		}
	}
}

self.onmessage = (event: MessageEvent<RequestMessage>) => {
	const request = event.data;
	if (request.type === 'abort') {
		controllers.get(request.id)?.abort();
		return;
	}
	if (request.type === 'cancel-prepare') {
		preparationControllers.get(request.id)?.abort();
		return;
	}
	if (request.type === 'prepare') {
		const controller = new AbortController();
		preparationControllers.set(request.id, controller);
		void waitForQueueToIdle()
			.then(() => loadGenerator(request.id, request.modelId, controller.signal))
			.then(() =>
				self.postMessage({
					type: 'prepared',
					id: request.id,
					device: runtimeDeviceByModel.get(request.modelId) ?? 'wasm',
				}),
			)
			.catch((error) =>
				self.postMessage({
					type: controller.signal.aborted ? 'cancelled' : 'error',
					id: request.id,
					message: error instanceof Error ? error.message : String(error),
				}),
			)
			.finally(() => preparationControllers.delete(request.id));
		return;
	}
	if (request.type === 'cache-status') {
		void Promise.all(
			LOCAL_BROWSER_MODELS.map(async (model) => {
				try {
					const status = await ModelRegistry.is_pipeline_cached_files('text-generation', model.id, {
						dtype: model.dtype,
					});
					if (status.allCached) return { cached: model.id };
					if (status.files.some((file) => file.cached)) return { partial: model.id };
					return null;
				} catch {
					return { failed: model.id };
				}
			}),
		).then((results) =>
			self.postMessage({
				type: 'cache-status',
				id: request.id,
				cachedModelIds: results.flatMap((result) =>
					result && 'cached' in result ? [result.cached] : [],
				),
				partialModelIds: results.flatMap((result) =>
					result && 'partial' in result ? [result.partial] : [],
				),
				failedModelIds: results.flatMap((result) =>
					result && 'failed' in result ? [result.failed] : [],
				),
			}),
		);
		return;
	}
	if (request.type === 'clear-cache') {
		void (async () => {
			if (
				processingQueue ||
				controllers.size ||
				requestQueue.length ||
				preparationControllers.size
			) {
				throw new Error(
					'Espera a que termine la descarga o respuesta actual antes de borrar modelos.',
				);
			}
			const models = request.modelIds.map((modelId) =>
				LOCAL_BROWSER_MODELS.find((candidate) => candidate.id === modelId),
			);
			if (models.some((model) => !model)) {
				throw new Error('La selección incluye un modelo que no pertenece al catálogo de Sandy.');
			}
			if (generatorModelId && request.modelIds.includes(generatorModelId) && generatorPromise) {
				const generator = await generatorPromise;
				await generator.dispose?.();
				generatorPromise = null;
				generatorModelId = null;
				warmedModelId = null;
				runtimeDeviceByModel.clear();
			}
			let filesDeleted = 0;
			let filesCached = 0;
			const modelsCleared: string[] = [];
			const failedModels: string[] = [];
			for (const model of models) {
				if (!model) continue;
				try {
					const result = await ModelRegistry.clear_pipeline_cache('text-generation', model.id, {
						dtype: model.dtype,
					});
					filesDeleted += result.filesDeleted;
					filesCached += result.filesCached;
					modelsCleared.push(model.id);
				} catch {
					failedModels.push(model.id);
				}
			}
			self.postMessage({
				type: 'cache-cleared',
				id: request.id,
				filesDeleted,
				filesCached,
				modelsCleared,
				failedModels,
			});
		})().catch((error: unknown) => {
			self.postMessage({
				type: 'error',
				id: request.id,
				message: error instanceof Error ? error.message : String(error),
			});
		});
		return;
	}
	const controller = new AbortController();
	controllers.set(request.id, controller);
	requestQueue.push(request);
	void processQueue();
};
