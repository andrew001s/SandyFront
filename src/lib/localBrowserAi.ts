import { buildLocalBrowserMessages } from '@/lib/localAiPrompt';
import { LOCAL_BROWSER_MODELS, getStoredLocalBrowserModel } from '@/lib/localBrowserModels';

export type LocalBrowserCacheClearResult = {
	filesDeleted: number;
	filesCached: number;
	modelsCleared: string[];
	failedModels: string[];
};

export type LocalBrowserModelCacheStatus = {
	cachedModelIds: string[];
	partialModelIds: string[];
	failedModelIds: string[];
};

type StreamEvent =
	| { type: 'delta'; id: number; text: string }
	| { type: 'done'; id: number }
	| { type: 'prepared'; id: number; device: 'webgpu' | 'wasm' }
	| { type: 'cancelled'; id: number; message: string }
	| {
			type: 'cache-status';
			id: number;
			cachedModelIds: string[];
			partialModelIds: string[];
			failedModelIds: string[];
	  }
	| {
			type: 'cache-cleared';
			id: number;
			filesDeleted: number;
			filesCached: number;
			modelsCleared: string[];
			failedModels: string[];
	  }
	| { type: 'error'; id: number; message: string }
	| { type: 'status'; id: number; detail: string };

export type LocalBrowserGenerationMode = 'chat' | 'voice' | 'strict';
export type LocalBrowserAiRuntime = { device: 'webgpu' | 'wasm' };

type StreamQueue = {
	id: number;
	values: string[];
	waiters: Array<() => void>;
	done: boolean;
	error: Error | null;
	onStatus?: (detail: string) => void;
	finish: () => void;
};

type Preparation = {
	statusListeners: Set<(detail: string) => void>;
	lastStatus?: string;
	resolve: (runtime: LocalBrowserAiRuntime) => void;
	reject: (error: Error) => void;
};

type CacheClear = {
	resolve: (result: LocalBrowserCacheClearResult) => void;
	reject: (error: Error) => void;
};

type CacheInventory = {
	resolve: (status: LocalBrowserModelCacheStatus) => void;
	reject: (error: Error) => void;
};

let worker: Worker | null = null;
let nextId = 1;
const requests = new Map<number, StreamQueue>();
const preparations = new Map<number, Preparation>();
const cacheClears = new Map<number, CacheClear>();
const cacheInventories = new Map<number, CacheInventory>();
let preparationPromise: Promise<LocalBrowserAiRuntime> | null = null;
let preparationModelId: string | null = null;
let preparationId: number | null = null;

function getWorker(): Worker {
	if (worker) return worker;
	worker = new Worker(new URL('../workers/localBrowserAi.worker.ts', import.meta.url), {
		type: 'module',
	});
	worker.onmessage = (event: MessageEvent<StreamEvent>) => {
		const data = event.data;
		const request = requests.get(data.id);
		if (!request) {
			const cacheClear = cacheClears.get(data.id);
			if (cacheClear) {
				if (data.type === 'cache-cleared') {
					cacheClears.delete(data.id);
					cacheClear.resolve({
						filesDeleted: data.filesDeleted,
						filesCached: data.filesCached,
						modelsCleared: data.modelsCleared,
						failedModels: data.failedModels,
					});
				} else if (data.type === 'error') {
					cacheClears.delete(data.id);
					cacheClear.reject(new Error(data.message));
				}
				return;
			}
			const cacheInventory = cacheInventories.get(data.id);
			if (cacheInventory) {
				if (data.type === 'cache-status') {
					cacheInventories.delete(data.id);
					cacheInventory.resolve({
						cachedModelIds: data.cachedModelIds,
						partialModelIds: data.partialModelIds,
						failedModelIds: data.failedModelIds,
					});
				} else if (data.type === 'error') {
					cacheInventories.delete(data.id);
					cacheInventory.reject(new Error(data.message));
				}
				return;
			}
			const preparation = preparations.get(data.id);
			if (!preparation) return;
			if (data.type === 'status') {
				preparation.lastStatus = data.detail;
				for (const listener of preparation.statusListeners) listener(data.detail);
			}
			if (data.type === 'prepared') {
				preparations.delete(data.id);
				if (preparationId === data.id) preparationId = null;
				preparation.resolve({ device: data.device });
			}
			if (data.type === 'error') {
				preparations.delete(data.id);
				if (preparationId === data.id) preparationId = null;
				preparation.reject(new Error(data.message));
			}
			if (data.type === 'cancelled') {
				preparations.delete(data.id);
				if (preparationId === data.id) preparationId = null;
				preparation.reject(new DOMException('Descarga cancelada.', 'AbortError'));
			}
			return;
		}
		if (data.type === 'delta') request.values.push(data.text);
		if (data.type === 'status') request.onStatus?.(data.detail);
		if (data.type === 'error') request.error = new Error(data.message);
		if (data.type === 'done' || data.type === 'error') request.finish();
		for (const wake of request.waiters.splice(0)) wake();
	};
	worker.onerror = (event) => {
		for (const request of requests.values()) {
			request.error = new Error(event.message || 'Falló el worker de IA local.');
			request.finish();
			for (const wake of request.waiters.splice(0)) wake();
		}
		for (const preparation of preparations.values()) {
			preparation.reject(new Error(event.message || 'Falló el worker de IA local.'));
		}
		preparations.clear();
		for (const cacheClear of cacheClears.values()) {
			cacheClear.reject(new Error(event.message || 'Falló el worker de IA local.'));
		}
		cacheClears.clear();
		for (const cacheInventory of cacheInventories.values()) {
			cacheInventory.reject(new Error(event.message || 'Falló el worker de IA local.'));
		}
		cacheInventories.clear();
		worker?.terminate();
		worker = null;
	};
	return worker;
}

/** Descarga y prepara el modelo antes de que llegue la primera intervención. */
export function prepareLocalBrowserAi(
	onStatus?: (detail: string) => void,
	modelId = getStoredLocalBrowserModel(),
): Promise<LocalBrowserAiRuntime> {
	if (preparationPromise && preparationModelId === modelId) {
		const currentPreparation = preparationId === null ? undefined : preparations.get(preparationId);
		if (onStatus && currentPreparation) {
			currentPreparation.statusListeners.add(onStatus);
			if (currentPreparation.lastStatus) onStatus(currentPreparation.lastStatus);
		}
		return preparationPromise;
	}
	const id = nextId++;
	const activeWorker = getWorker();
	if (preparationId !== null) {
		activeWorker.postMessage({ type: 'cancel-prepare', id: preparationId });
	}
	preparationModelId = modelId;
	preparationId = id;
	const promise = new Promise<LocalBrowserAiRuntime>((resolve, reject) => {
		preparations.set(id, {
			statusListeners: onStatus ? new Set([onStatus]) : new Set(),
			resolve,
			reject,
		});
		activeWorker.postMessage({ type: 'prepare', id, modelId });
	}).catch((error: unknown) => {
		if (preparationPromise === promise) {
			preparationPromise = null;
			preparationModelId = null;
			preparationId = null;
		}
		throw error;
	});
	preparationPromise = promise;
	return preparationPromise;
}

/** Stops the currently loading model, if it matches the selected model. */
export function cancelLocalBrowserAiPreparation(modelId?: string): void {
	if (preparationId === null || (modelId && preparationModelId !== modelId)) return;
	worker?.postMessage({ type: 'cancel-prepare', id: preparationId });
}

/** Reports which curated models are fully available in the current browser cache. */
export function getLocalBrowserModelCacheStatus(): Promise<LocalBrowserModelCacheStatus> {
	const id = nextId++;
	const activeWorker = getWorker();
	return new Promise<LocalBrowserModelCacheStatus>((resolve, reject) => {
		cacheInventories.set(id, { resolve, reject });
		activeWorker.postMessage({ type: 'cache-status', id });
	});
}

/** Unloads an idle model and deletes only its Transformers.js browser cache. */
export function clearLocalBrowserModelCache(
	modelId: string,
): Promise<LocalBrowserCacheClearResult> {
	return clearLocalBrowserModelCaches([modelId]);
}

/** Removes caches only for models included in Sandy's curated browser model catalog. */
export function clearAllLocalBrowserModelCaches(): Promise<LocalBrowserCacheClearResult> {
	return clearLocalBrowserModelCaches(LOCAL_BROWSER_MODELS.map(({ id }) => id));
}

function clearLocalBrowserModelCaches(modelIds: string[]): Promise<LocalBrowserCacheClearResult> {
	const id = nextId++;
	const activeWorker = getWorker();
	return new Promise<LocalBrowserCacheClearResult>((resolve, reject) => {
		cacheClears.set(id, { resolve, reject });
		activeWorker.postMessage({ type: 'clear-cache', id, modelIds });
	}).then((result) => {
		if (preparationModelId && modelIds.includes(preparationModelId)) {
			preparationPromise = null;
			preparationModelId = null;
			preparationId = null;
		}
		return result;
	});
}

export async function* streamLocalBrowserAi(
	systemPrompt: string,
	message: string,
	signal?: AbortSignal,
	onStatus?: (detail: string) => void,
	modelId = getStoredLocalBrowserModel(),
	generationMode: LocalBrowserGenerationMode = 'chat',
	stopSequences: string[] = [],
): AsyncGenerator<string> {
	if (signal?.aborted) return;
	const id = nextId++;
	const activeWorker = getWorker();
	let resolveFinished: (() => void) | null = null;
	const finished = new Promise<void>((resolve) => {
		resolveFinished = resolve;
	});
	const request: StreamQueue = {
		id,
		values: [],
		waiters: [],
		done: false,
		error: null,
		onStatus,
		finish() {
			if (request.done) return;
			request.done = true;
			requests.delete(id);
			resolveFinished?.();
		},
	};
	requests.set(id, request);
	const stopMarkers = [...new Set([...stopSequences, '[[REACTION:', '[[EMOTION:'])]
		.map((sequence) => sequence.trim())
		.filter((sequence) => sequence.length > 0 && sequence.length <= 120);
	let pendingText = '';
	let stopMatched = false;
	const abort = () => {
		activeWorker.postMessage({ type: 'abort', id });
		request.error = new DOMException('Generation stopped', 'AbortError');
		request.finish();
		for (const wake of request.waiters.splice(0)) wake();
	};
	signal?.addEventListener('abort', abort, { once: true });
	activeWorker.postMessage({
		type: 'generate',
		id,
		modelId,
		generationMode,
		messages: buildLocalBrowserMessages(systemPrompt, message),
	});

	try {
		while (true) {
			while (request.values.length) {
				pendingText += request.values.shift() ?? '';
				let earliestStop = -1;
				for (const stopMarker of stopMarkers) {
					const markerIndex = pendingText.indexOf(stopMarker);
					if (markerIndex >= 0 && (earliestStop < 0 || markerIndex < earliestStop)) {
						earliestStop = markerIndex;
					}
				}

				if (earliestStop >= 0) {
					const safeText = pendingText.slice(0, earliestStop);
					if (safeText) yield safeText;
					pendingText = '';
					stopMatched = true;
					activeWorker.postMessage({ type: 'abort', id });
					request.finish();
					break;
				}

				let possibleMarkerPrefix = 0;
				for (const stopMarker of stopMarkers) {
					const maxPrefixLength = Math.min(stopMarker.length - 1, pendingText.length);
					for (let length = maxPrefixLength; length > possibleMarkerPrefix; length--) {
						if (stopMarker.startsWith(pendingText.slice(-length))) {
							possibleMarkerPrefix = length;
							break;
						}
					}
				}
				const safeLength = pendingText.length - possibleMarkerPrefix;
				if (safeLength > 0) {
					yield pendingText.slice(0, safeLength);
					pendingText = pendingText.slice(safeLength);
				}
			}
			if (request.done) {
				if (request.error) throw request.error;
				if (!stopMatched && pendingText) yield pendingText;
				break;
			}
			await Promise.race([finished, new Promise<void>((resolve) => request.waiters.push(resolve))]);
		}
	} finally {
		signal?.removeEventListener('abort', abort);
		if (!request.done) abort();
	}
}
