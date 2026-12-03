export type LocalBrowserModel = {
	id: string;
	name: string;
	description: string;
	download: string;
	estimatedDownloadBytes: number;
	dtype: 'q4' | 'q4f16';
	webGpuOnly?: boolean;
	disableThinking?: boolean;
};

/** Curated Transformers.js models with published ONNX weights. */
export const LOCAL_BROWSER_MODELS: LocalBrowserModel[] = [
	{
		id: 'onnx-community/gemma-3-1b-it-ONNX',
		name: 'Gemma 3 · 1B',
		description: 'Mejor equilibrio para seguir instrucciones y mantener la personalidad.',
		download: '~860 MB',
		estimatedDownloadBytes: 860 * 1024 ** 2,
		dtype: 'q4',
	},
	{
		id: 'onnx-community/Qwen2.5-1.5B-Instruct',
		name: 'Qwen 2.5 · 1.5B',
		description: 'Más capacidad que los modelos compactos; descarga y uso de memoria mayores.',
		download: '~1.8 GB',
		estimatedDownloadBytes: 1.8 * 1024 ** 3,
		dtype: 'q4',
	},
	{
		id: 'onnx-community/Llama-3.2-1B-Instruct-ONNX',
		name: 'Llama 3.2 · 1B',
		description: 'Alternativa multilingüe de 1B; requiere aceptar la licencia de Llama.',
		download: '~1.1 GB',
		estimatedDownloadBytes: 1.1 * 1024 ** 3,
		dtype: 'q4f16',
	},
	{
		id: 'onnx-community/Phi-3.5-mini-instruct-onnx-web',
		name: 'Phi 3.5 Mini · 3.8B',
		description: 'La opción más capaz de la lista; descarga grande y requiere GPU compatible.',
		download: '~2.3 GB',
		estimatedDownloadBytes: 2.3 * 1024 ** 3,
		dtype: 'q4f16',
		webGpuOnly: true,
	},
	{
		id: 'onnx-community/Qwen3-0.6B-ONNX',
		name: 'Qwen 3 · 0.6B',
		description:
			'Alternativa compacta de Qwen; requiere una descarga mayor de lo que su tamaño sugiere.',
		download: '~900 MB',
		estimatedDownloadBytes: 900 * 1024 ** 2,
		dtype: 'q4',
		disableThinking: true,
	},
	{
		id: 'onnx-community/Qwen3-1.7B-ONNX',
		name: 'Qwen 3 · 1.7B',
		description: 'Más capacidad para seguir instrucciones; necesita más memoria que Gemma 1B.',
		download: '~1.5 GB',
		estimatedDownloadBytes: 1.5 * 1024 ** 3,
		dtype: 'q4f16',
		disableThinking: true,
	},
	{
		id: 'onnx-community/Qwen2.5-0.5B-Instruct',
		name: 'Qwen 2.5 · 0.5B',
		description: 'La descarga más pequeña; respuestas más simples.',
		download: '~790 MB',
		estimatedDownloadBytes: 790 * 1024 ** 2,
		dtype: 'q4',
	},
];

export const DEFAULT_LOCAL_BROWSER_MODEL_ID = LOCAL_BROWSER_MODELS[0].id;

export function getLocalBrowserModel(id: string): LocalBrowserModel {
	return LOCAL_BROWSER_MODELS.find((model) => model.id === id) ?? LOCAL_BROWSER_MODELS[0];
}

const LOCAL_BROWSER_MODEL_KEY = 'sandy_local_browser_model';

export function getStoredLocalBrowserModel(): string {
	if (typeof window === 'undefined') return DEFAULT_LOCAL_BROWSER_MODEL_ID;
	try {
		const value = window.localStorage.getItem(LOCAL_BROWSER_MODEL_KEY)?.trim();
		return LOCAL_BROWSER_MODELS.some((model) => model.id === value)
			? (value as string)
			: DEFAULT_LOCAL_BROWSER_MODEL_ID;
	} catch {
		return DEFAULT_LOCAL_BROWSER_MODEL_ID;
	}
}

export function storeLocalBrowserModel(id: string): void {
	if (!LOCAL_BROWSER_MODELS.some((model) => model.id === id) || typeof window === 'undefined')
		return;
	try {
		window.localStorage.setItem(LOCAL_BROWSER_MODEL_KEY, id);
	} catch {
		// Storage may be unavailable in private browsing; the active page still uses the selection.
	}
}
