import { fetchLocalAiContext } from '@/api/localAiContext';
import { ConversationMemoryControls } from '@/components/Settings/ConversationMemoryControls';
import { SettingsSectionCard } from '@/components/Settings/SettingsSectionCard';
import { DEFAULT_CHAT_COMMAND } from '@/components/Settings/settings.constants';
import type { ChatTriggerMode, SettingsFormState } from '@/components/Settings/settings.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { AiProvider } from '@/lib/ai-provider';
import type { LocalAiMode } from '@/lib/local-ai-config';
import { buildLocalBrowserPrompt } from '@/lib/localAiPrompt';
import {
	cancelLocalBrowserAiPreparation,
	clearAllLocalBrowserModelCaches,
	clearLocalBrowserModelCache,
	getLocalBrowserModelCacheStatus,
	prepareLocalBrowserAi,
	streamLocalBrowserAi,
} from '@/lib/localBrowserAi';
import {
	DEFAULT_LOCAL_BROWSER_MODEL_ID,
	LOCAL_BROWSER_MODELS,
	getLocalBrowserModel,
	getStoredLocalBrowserModel,
	storeLocalBrowserModel,
} from '@/lib/localBrowserModels';
import {
	AlertCircle,
	Bot,
	CheckCircle2,
	Download,
	Layers,
	LoaderCircle,
	Terminal,
	Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type AiProviderSectionProps = {
	form: SettingsFormState;
	geminiState: string;
	openRouterState: string;
	localAiState: string;
	localAiMode: LocalAiMode;
	browserSupportsWebGpu: boolean;
	setOpenRouterModalOpen: (open: boolean) => void;
	updateField: (field: keyof SettingsFormState, value: string) => void;
	updateLocalAiMode: (value: LocalAiMode) => void;
	onProviderChange: (value: AiProvider) => void;
	updateChunkSize: (value: string) => void;
	updateChatTriggerMode: (value: ChatTriggerMode) => void;
	updateChatCommand: (value: string) => void;
	updateConversationMemoryEnabled: (enabled: boolean) => void;
};

const PROVIDER_LABELS: Record<AiProvider, string> = {
	gemini: 'Gemini activo',
	openrouter: 'OpenRouter activo',
	local: 'Modelo local activo',
};

function formatStorageSize(bytes: number): string {
	const gigabytes = bytes / 1024 ** 3;
	return gigabytes >= 1 ? `${gigabytes.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

export function AiProviderSection({
	form,
	geminiState,
	openRouterState,
	localAiState,
	localAiMode,
	browserSupportsWebGpu,
	setOpenRouterModalOpen,
	updateField,
	updateLocalAiMode,
	onProviderChange,
	updateChunkSize,
	updateChatTriggerMode,
	updateChatCommand,
	updateConversationMemoryEnabled,
}: AiProviderSectionProps) {
	const previewCommand = form.chat_command || DEFAULT_CHAT_COMMAND;
	const [localModelStatus, setLocalModelStatus] = useState('');
	const [localModelRetry, setLocalModelRetry] = useState(0);
	const [browserModelId, setBrowserModelId] = useState(DEFAULT_LOCAL_BROWSER_MODEL_ID);
	const [browserModelPreferenceReady, setBrowserModelPreferenceReady] = useState(false);
	const [modelTestPrompt, setModelTestPrompt] = useState(
		'Hola, ¿qué juego me recomiendas para el directo?',
	);
	const [modelTestResponse, setModelTestResponse] = useState('');
	const [modelTestError, setModelTestError] = useState('');
	const [modelTestNotice, setModelTestNotice] = useState('');
	const [isTestingModel, setIsTestingModel] = useState(false);
	const [clearingBrowserModelId, setClearingBrowserModelId] = useState<string | null>(null);
	const [isClearingAllBrowserModels, setIsClearingAllBrowserModels] = useState(false);
	const [clearAllModelsDialogOpen, setClearAllModelsDialogOpen] = useState(false);
	const [modelToClear, setModelToClear] = useState<string | null>(null);
	const [modelCacheNotice, setModelCacheNotice] = useState('');
	const [browserStorage, setBrowserStorage] = useState<{
		quota: number;
		usage: number;
		persisted: boolean | null;
	} | null>(null);
	const [isRequestingPersistentStorage, setIsRequestingPersistentStorage] = useState(false);
	const [storagePersistenceNotice, setStoragePersistenceNotice] = useState('');
	const [storageRefresh, setStorageRefresh] = useState(0);
	const [cachedModelIds, setCachedModelIds] = useState<string[]>([]);
	const [partialCacheModelIds, setPartialCacheModelIds] = useState<string[]>([]);
	const [failedCacheModelIds, setFailedCacheModelIds] = useState<string[]>([]);
	const [isCheckingModelCache, setIsCheckingModelCache] = useState(false);
	const [hasCheckedModelCache, setHasCheckedModelCache] = useState(false);
	const [cacheInventoryError, setCacheInventoryError] = useState('');
	const isClearingBrowserModel = clearingBrowserModelId !== null;
	const modelTestController = useRef<AbortController | null>(null);
	const localWebGpuSelected = form.ai_provider === 'local' && localAiMode === 'webgpu';
	const selectedBrowserModel = getLocalBrowserModel(browserModelId);
	const pendingBrowserModelClear = modelToClear
		? (LOCAL_BROWSER_MODELS.find((model) => model.id === modelToClear) ?? null)
		: null;
	const localModelDownloading = /Descargando modelo local/i.test(localModelStatus);
	const localModelProgressMatch = localModelStatus.match(/Descargando modelo local:\s*(\d+)%/i);
	const localModelProgress = localModelProgressMatch ? Number(localModelProgressMatch[1]) : null;
	const localModelTransferDetail =
		localModelDownloading && localModelStatus.includes('·')
			? localModelStatus.slice(localModelStatus.indexOf('·') + 1).trim()
			: '';
	const localModelReady = /Modelo local listo/i.test(localModelStatus);
	const localModelError = /No se pudo preparar el modelo:/i.test(localModelStatus);
	const localModelFallback = /WebGPU no pudo iniciar|CPU\/WASM/i.test(localModelStatus);
	const localModelOptimizing = /Optimizando el modelo/i.test(localModelStatus);
	const localModelPreparing = /Preparando el modelo local/i.test(localModelStatus);
	const localModelCancelling = /Cancelando descarga/i.test(localModelStatus);
	const localModelBusy =
		localModelDownloading || localModelPreparing || localModelOptimizing || localModelCancelling;
	const localModelCancelled = /Descarga cancelada/i.test(localModelStatus);
	const localModelRemoved = /Descarga eliminada/i.test(localModelStatus);
	const localModelErrorDetail = localModelError
		? localModelStatus.replace(/^No se pudo preparar el modelo:\s*/i, '')
		: '';
	const localModelMemoryError = /No alcanzó la memoria disponible/i.test(localModelErrorDetail);
	const localModelSpaceError =
		/quota(?:\s|_|-)*(?:has\s+been\s+)?exceeded|exceeded.*quota|storage quota|insufficient storage|no space left|disk full/i.test(
			localModelErrorDetail,
		);
	const isConfigured = localWebGpuSelected
		? localModelReady
		: form.ai_provider === 'gemini'
			? geminiState === 'Configurado'
			: form.ai_provider === 'openrouter'
				? openRouterState === 'Configurado'
				: localAiState === 'Configurado';
	const statusLabel = localWebGpuSelected
		? localModelReady
			? 'Listo'
			: localModelError
				? 'Revisar'
				: localModelCancelling
					? 'Cancelando'
					: !browserSupportsWebGpu
						? 'No compatible'
						: localModelRemoved
							? 'Sin descargar'
							: localModelCancelled
								? 'Cancelada'
								: localModelDownloading
									? 'Descargando'
									: localModelOptimizing
										? 'Optimizando'
										: 'Preparando'
		: isConfigured
			? 'Listo'
			: 'Pendiente';
	const statusTone = localWebGpuSelected
		? localModelReady
			? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
			: localModelError || !browserSupportsWebGpu
				? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
				: 'border-primary/30 bg-primary/10 text-primary'
		: isConfigured
			? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
			: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400';
	const browserStorageAvailable = browserStorage
		? Math.max(0, browserStorage.quota - browserStorage.usage)
		: null;
	const storageMayBeTight =
		browserStorageAvailable !== null &&
		browserStorageAvailable < selectedBrowserModel.estimatedDownloadBytes;

	useEffect(() => {
		setBrowserModelId(getStoredLocalBrowserModel());
		setBrowserModelPreferenceReady(true);
	}, []);

	useEffect(() => {
		let active = true;
		const refresh = () => {
			if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return;
			const storage = navigator.storage;
			const persistence =
				typeof storage.persisted === 'function'
					? storage.persisted().catch(() => null)
					: Promise.resolve(null);
			void Promise.all([storage.estimate(), persistence])
				.then(([estimate, persisted]) => {
					if (active && estimate.quota !== undefined && estimate.usage !== undefined) {
						setBrowserStorage({ quota: estimate.quota, usage: estimate.usage, persisted });
					}
				})
				.catch(() => undefined);
		};
		const refreshWhenVisible = () => {
			if (document.visibilityState === 'visible') refresh();
		};
		refresh();
		window.addEventListener('focus', refresh);
		document.addEventListener('visibilitychange', refreshWhenVisible);
		return () => {
			active = false;
			window.removeEventListener('focus', refresh);
			document.removeEventListener('visibilitychange', refreshWhenVisible);
		};
	}, [storageRefresh]);

	useEffect(() => {
		if (!localWebGpuSelected) return;
		let active = true;
		const refresh = () => {
			setIsCheckingModelCache(true);
			setCacheInventoryError('');
			void getLocalBrowserModelCacheStatus()
				.then((status) => {
					if (!active) return;
					setCachedModelIds(status.cachedModelIds);
					setPartialCacheModelIds(status.partialModelIds);
					setFailedCacheModelIds(status.failedModelIds);
				})
				.catch((error: unknown) => {
					if (active) {
						setCacheInventoryError(
							error instanceof Error ? error.message : 'No se pudo consultar la caché local.',
						);
					}
				})
				.finally(() => {
					if (active) {
						setIsCheckingModelCache(false);
						setHasCheckedModelCache(true);
					}
				});
		};
		const refreshWhenVisible = () => {
			if (document.visibilityState === 'visible') refresh();
		};
		refresh();
		window.addEventListener('focus', refresh);
		document.addEventListener('visibilitychange', refreshWhenVisible);
		return () => {
			active = false;
			window.removeEventListener('focus', refresh);
			document.removeEventListener('visibilitychange', refreshWhenVisible);
		};
	}, [localWebGpuSelected, storageRefresh]);

	useEffect(() => () => modelTestController.current?.abort(), []);

	useEffect(() => {
		if (!browserModelPreferenceReady || !localWebGpuSelected || !browserSupportsWebGpu) {
			setLocalModelStatus('');
			return;
		}

		let active = true;
		setLocalModelStatus('Preparando el modelo local…');
		void prepareLocalBrowserAi((detail) => {
			if (active) setLocalModelStatus(detail);
		}, browserModelId)
			.then(({ device }) => {
				if (active) {
					setLocalModelStatus(
						device === 'webgpu' ? 'Modelo local listo · WebGPU.' : 'Modelo local listo · CPU/WASM.',
					);
					setStorageRefresh((value) => value + 1);
				}
			})
			.catch((error: unknown) => {
				if (!active) return;
				if (error instanceof DOMException && error.name === 'AbortError') {
					setLocalModelStatus('Descarga cancelada.');
					setStorageRefresh((value) => value + 1);
					return;
				}
				const detail = error instanceof Error ? error.message : String(error);
				setLocalModelStatus(`No se pudo preparar el modelo: ${detail.slice(0, 140)}`);
				setStorageRefresh((value) => value + 1);
			});

		return () => {
			active = false;
		};
	}, [
		localWebGpuSelected,
		browserSupportsWebGpu,
		localModelRetry,
		browserModelId,
		browserModelPreferenceReady,
	]);

	const statusDescription = localModelReady
		? localModelFallback
			? 'El modelo está guardado y funciona en este dispositivo con CPU/WASM. WebGPU no pudo iniciarse; la inferencia sigue siendo local, aunque puede tardar más.'
			: 'Descarga guardada en este navegador y acelerada con WebGPU. Sandy ya puede responder sin volver a descargarlo.'
		: localModelError
			? localModelSpaceError
				? 'El navegador no tiene espacio suficiente para guardar este modelo. Libera espacio en las descargas guardadas o elige un modelo más pequeño y vuelve a intentarlo.'
				: `${localModelErrorDetail} Revisa tu conexión e inténtalo de nuevo.`
			: localModelRemoved
				? 'El modelo se eliminó del almacenamiento de este navegador y se descargará de nuevo cuando lo vuelvas a usar.'
				: localModelCancelling
					? 'Se está deteniendo la descarga y cerrando la solicitud activa.'
					: localModelCancelled
						? 'Se detuvo la descarga. Los archivos que ya se recibieron pueden permanecer en caché y se reutilizarán si vuelves a preparar este modelo.'
						: localModelOptimizing
							? 'La descarga terminó. Se está preparando el motor para reducir la espera de la primera respuesta.'
							: localModelFallback
								? 'La aceleración gráfica no inició; estamos probando el procesamiento local compatible.'
								: localModelPreparing
									? 'Cargando el modelo guardado en este navegador y preparando el motor local.'
									: 'La primera descarga puede tardar. Espera a que termine; después el modelo quedará guardado en este navegador.';

	const selectLocalBrowserModel = (modelId: string) => {
		storeLocalBrowserModel(modelId);
		modelTestController.current?.abort();
		setBrowserModelId(modelId);
		setLocalModelStatus('');
		setModelCacheNotice('');
		setModelTestResponse('');
		setModelTestError('');
		setModelTestNotice('');
	};

	const requestPersistentBrowserStorage = async () => {
		if (typeof navigator === 'undefined' || typeof navigator.storage?.persist !== 'function') {
			setStoragePersistenceNotice(
				'Este navegador no permite solicitar almacenamiento persistente.',
			);
			return;
		}
		setIsRequestingPersistentStorage(true);
		setStoragePersistenceNotice('');
		try {
			const persisted = await navigator.storage.persist();
			setBrowserStorage((current) => (current ? { ...current, persisted } : current));
			setStoragePersistenceNotice(
				persisted
					? 'El navegador no debería borrar automáticamente los datos de Sandy para liberar espacio. Aún puedes borrarlos desde los ajustes del navegador.'
					: 'El navegador no concedió protección contra el borrado automático. Puedes seguir usando el modelo; quizá debas descargarlo otra vez si se limpia la caché.',
			);
		} catch {
			setStoragePersistenceNotice('No se pudo consultar la conservación del almacenamiento.');
		} finally {
			setIsRequestingPersistentStorage(false);
		}
	};

	const runLocalModelPreview = async () => {
		const message = modelTestPrompt.trim();
		if (!message || isTestingModel || !localModelReady) return;

		const controller = new AbortController();
		modelTestController.current = controller;
		setIsTestingModel(true);
		setModelTestError('');
		setModelTestNotice('');
		setModelTestResponse('');
		try {
			const context = await fetchLocalAiContext(controller.signal);
			const systemPrompt = buildLocalBrowserPrompt(context.systemPrompt, 'chat');
			let response = '';
			for await (const part of streamLocalBrowserAi(
				systemPrompt,
				message,
				controller.signal,
				undefined,
				browserModelId,
			)) {
				response += part;
				setModelTestResponse(response);
			}
		} catch (error) {
			if (!controller.signal.aborted) {
				setModelTestError(
					error instanceof Error ? error.message : 'No se pudo generar la respuesta de prueba.',
				);
			}
		} finally {
			if (modelTestController.current === controller) modelTestController.current = null;
			setIsTestingModel(false);
		}
	};

	const removeLocalBrowserModel = async (modelId = browserModelId) => {
		if (isClearingBrowserModel) return;
		setClearingBrowserModelId(modelId);
		setModelCacheNotice('');
		try {
			const result = await clearLocalBrowserModelCache(modelId);
			setStorageRefresh((value) => value + 1);
			if (modelId === browserModelId) {
				setLocalModelStatus('Descarga eliminada.');
				setModelTestResponse('');
			}
			const modelName = LOCAL_BROWSER_MODELS.find((model) => model.id === modelId)?.name ?? modelId;
			setModelCacheNotice(
				result.filesDeleted > 0
					? `Se eliminaron ${result.filesDeleted} archivos de ${modelName}. Se volverá a descargar cuando lo uses.`
					: `No había archivos de ${modelName} en la caché.`,
			);
		} catch (error) {
			setModelCacheNotice(
				error instanceof Error ? error.message : 'No se pudo eliminar la descarga del modelo.',
			);
		} finally {
			setClearingBrowserModelId(null);
		}
	};

	const removeAllLocalBrowserModels = async () => {
		if (isClearingAllBrowserModels || isTestingModel) return;
		setIsClearingAllBrowserModels(true);
		setModelCacheNotice('');
		try {
			const result = await clearAllLocalBrowserModelCaches();
			setStorageRefresh((value) => value + 1);
			const removedSelectedModel = result.modelsCleared.includes(browserModelId);
			if (removedSelectedModel) {
				setLocalModelStatus('Descarga eliminada.');
				setModelTestResponse('');
			}
			const failedNames = result.failedModels
				.map((id) => LOCAL_BROWSER_MODELS.find((model) => model.id === id)?.name ?? id)
				.join(', ');
			const outcome = result.filesDeleted
				? `Se eliminaron ${result.filesDeleted} archivos de ${result.modelsCleared.length} modelos.`
				: 'No se encontraron archivos descargados para eliminar.';
			setModelCacheNotice(
				failedNames
					? `${outcome} No se pudieron limpiar: ${failedNames}.`
					: `${outcome} Se descargarán de nuevo cuando los uses.`,
			);
		} catch (error) {
			setModelCacheNotice(
				error instanceof Error ? error.message : 'No se pudieron eliminar las descargas.',
			);
		} finally {
			setIsClearingAllBrowserModels(false);
			setClearAllModelsDialogOpen(false);
		}
	};

	const confirmRemoveLocalBrowserModel = async () => {
		if (!modelToClear || isClearingBrowserModel || isTestingModel || localModelBusy) return;
		await removeLocalBrowserModel(modelToClear);
		setModelToClear(null);
	};
	const statusTitle = localModelReady
		? localModelFallback
			? 'Modelo listo en CPU/WASM'
			: 'Modelo listo con WebGPU'
		: localModelError
			? localModelSpaceError
				? 'Espacio insuficiente'
				: 'No se pudo descargar el modelo'
			: localModelCancelling
				? 'Cancelando la preparación'
				: localModelCancelled
					? 'Descarga cancelada'
					: localModelRemoved
						? 'Descarga eliminada'
						: localModelDownloading
							? `Descargando el modelo de respuesta${localModelProgress === null ? '' : ` · ${localModelProgress}%`}`
							: localModelOptimizing
								? 'Optimizando para la primera respuesta'
								: localModelFallback
									? 'Preparando una alternativa compatible'
									: localModelPreparing
										? 'Cargando el modelo local'
										: 'Preparando el modelo local';
	const modelStatusCard = localWebGpuSelected && browserSupportsWebGpu && (
		<div
			className={`rounded-xl border p-3 ${localModelError ? 'border-destructive/30 bg-destructive/5' : localModelReady ? 'border-emerald-500/25 bg-emerald-500/5' : 'border-primary/25 bg-primary/5'}`}
			aria-live='polite'
		>
			<div className='flex items-start gap-2.5'>
				<div className='mt-0.5 shrink-0' aria-hidden='true'>
					{localModelReady ? (
						<CheckCircle2 className='size-4 text-emerald-500' />
					) : localModelError ? (
						<AlertCircle className='size-4 text-destructive' />
					) : localModelDownloading ? (
						<Download className='size-4 text-primary' />
					) : localModelCancelled ? (
						<Download className='size-4 text-muted-foreground' />
					) : (
						<LoaderCircle className='size-4 animate-spin text-primary' />
					)}
				</div>
				<div className='min-w-0 flex-1'>
					<p className='font-medium text-foreground text-xs'>{statusTitle}</p>
					<p className='mt-1 text-muted-foreground text-xs leading-relaxed'>{statusDescription}</p>
					{localModelProgress !== null && !localModelReady && !localModelError && (
						<div
							className='mt-2 h-1.5 overflow-hidden rounded-full bg-muted'
							role='progressbar'
							aria-label='Descarga del modelo local'
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={localModelProgress}
							tabIndex={0}
						>
							<div
								className='h-full rounded-full bg-primary transition-[width] duration-300'
								style={{ width: `${localModelProgress}%` }}
							/>
						</div>
					)}
					{localModelTransferDetail && (
						<p className='mt-1 text-muted-foreground text-xs tabular-nums'>
							{localModelTransferDetail}
						</p>
					)}
					{(localModelError || localModelCancelled) && (
						<Button
							type='button'
							variant='link'
							onClick={() => setLocalModelRetry((retry) => retry + 1)}
							className='mt-1 h-auto p-0 font-medium text-xs'
						>
							{localModelCancelled ? 'Continuar descarga' : 'Reintentar descarga'}
						</Button>
					)}
					{localModelError && localModelSpaceError && (
						<div className='mt-2 flex flex-wrap gap-2'>
							{(cachedModelIds.length > 0 || partialCacheModelIds.length > 0) && (
								<Button
									type='button'
									variant='outline'
									size='sm'
									onClick={() => setClearAllModelsDialogOpen(true)}
								>
									Liberar espacio
								</Button>
							)}
							{LOCAL_BROWSER_MODELS.filter(
								(model) =>
									model.estimatedDownloadBytes < selectedBrowserModel.estimatedDownloadBytes,
							)
								.slice(0, 2)
								.map((model) => (
									<Button
										key={model.id}
										type='button'
										variant='outline'
										size='sm'
										onClick={() => selectLocalBrowserModel(model.id)}
									>
										Usar {model.name}
									</Button>
								))}
						</div>
					)}
					{localModelError && localModelMemoryError && !localModelSpaceError && (
						<div className='mt-2 flex flex-wrap gap-2'>
							{[
								['onnx-community/Qwen3-0.6B-ONNX', 'Usar Qwen 3 · 0.6B'],
								['onnx-community/Qwen2.5-0.5B-Instruct', 'Usar Qwen 2.5 · 0.5B'],
							].map(([modelId, label]) => (
								<Button
									key={modelId}
									type='button'
									variant='outline'
									size='sm'
									onClick={() => selectLocalBrowserModel(modelId)}
								>
									{label}
								</Button>
							))}
						</div>
					)}
					{(localModelDownloading ||
						localModelPreparing ||
						localModelOptimizing ||
						localModelCancelling) && (
						<Button
							type='button'
							variant='link'
							onClick={() => {
								cancelLocalBrowserAiPreparation(browserModelId);
								setLocalModelStatus('Cancelando descarga…');
							}}
							disabled={localModelCancelling}
							className='mt-1 h-auto p-0 font-medium text-xs'
						>
							{localModelCancelling
								? 'Cancelando…'
								: localModelDownloading
									? 'Cancelar descarga'
									: 'Cancelar preparación'}
						</Button>
					)}
				</div>
			</div>
		</div>
	);

	return (
		<SettingsSectionCard
			icon={<Bot className='size-5' />}
			title='Proveedor de IA'
			description='Elige un proveedor en la nube o ejecuta un modelo local en tu equipo.'
			statusLabel={statusLabel}
			statusTone={statusTone}
			highlighted
		>
			<Tabs
				value={form.ai_provider}
				onValueChange={(value) => onProviderChange(value as AiProvider)}
				className='w-full'
			>
				<TabsList className='w-full'>
					<TabsTrigger value='gemini' className='flex-1'>
						Gemini
					</TabsTrigger>
					<TabsTrigger value='openrouter' className='flex-1'>
						OpenRouter
					</TabsTrigger>
					<TabsTrigger value='local' className='flex-1'>
						Modelo local
					</TabsTrigger>
				</TabsList>

				<TabsContent value='gemini'>
					<div className='space-y-2 pt-4'>
						<Label htmlFor='gemini_api_key'>Gemini API Key</Label>
						<Input
							id='gemini_api_key'
							type='password'
							placeholder='AIza...'
							value={form.gemini_api_key}
							onChange={(event) => updateField('gemini_api_key', event.target.value)}
						/>
					</div>
				</TabsContent>

				<TabsContent value='openrouter'>
					<div className='grid gap-4 pt-4 lg:grid-cols-2'>
						<div className='space-y-2 lg:col-span-2'>
							<Label htmlFor='openrouter_api_key'>OpenRouter API Key</Label>
							<Input
								id='openrouter_api_key'
								type='password'
								placeholder='sk-or-v1-...'
								value={form.openrouter_api_key}
								onChange={(event) => updateField('openrouter_api_key', event.target.value)}
							/>
						</div>
						<div className='space-y-2 lg:col-span-2'>
							<Label htmlFor='openrouter_model'>OpenRouter Model</Label>
							<div className='flex flex-col gap-3 sm:flex-row'>
								<Input
									id='openrouter_model'
									readOnly
									value={form.openrouter_model || 'Selecciona un modelo de texto'}
									className='bg-background/70'
								/>
								<Button
									type='button'
									variant='outline'
									onClick={() => setOpenRouterModalOpen(true)}
									className='shrink-0'
								>
									Buscar modelos
								</Button>
							</div>
						</div>
					</div>
				</TabsContent>

				<TabsContent value='local'>
					<Tabs
						value={localAiMode}
						onValueChange={(value) => updateLocalAiMode(value as LocalAiMode)}
						className='pt-4'
					>
						<TabsList className='w-full'>
							<TabsTrigger value='api' className='flex-1'>
								Ollama / API local
							</TabsTrigger>
							<TabsTrigger value='webgpu' className='flex-1'>
								GPU en el navegador
							</TabsTrigger>
						</TabsList>
						<TabsContent value='api'>
							<div className='grid gap-4 pt-4 lg:grid-cols-2'>
								<div className='space-y-2 lg:col-span-2'>
									<Label htmlFor='local_api_url'>URL de la API</Label>
									<Input
										id='local_api_url'
										type='url'
										placeholder='http://localhost:11434'
										value={form.local_api_url}
										onChange={(event) => updateField('local_api_url', event.target.value)}
									/>
									<p className='text-muted-foreground text-xs'>
										Sirve cualquier servidor compatible con la API de OpenAI: Ollama, LM Studio,
										llama.cpp o vLLM. Pega la raíz y se completa <code>/v1/chat/completions</code>,
										o escribe la ruta entera si tu servidor la tiene en otro sitio.
									</p>
								</div>
								<div className='space-y-2 lg:col-span-2'>
									<Label htmlFor='local_model'>Modelo (opcional)</Label>
									<Input
										id='local_model'
										placeholder='Identificador del modelo cargado'
										value={form.local_model}
										onChange={(event) => updateField('local_model', event.target.value)}
									/>
									<p className='text-muted-foreground text-xs'>
										Es el identificador del modelo cargado. Ollama y vLLM lo requieren; LM Studio
										suele usar el modelo activo.
									</p>
								</div>
								<div className='rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs lg:col-span-2'>
									<p className='font-medium text-amber-600 dark:text-amber-400'>
										El navegador se conecta directo a tu servidor
									</p>
									<p className='mt-1 text-muted-foreground'>
										Por eso este es el único motor que transmite la respuesta token a token y
										empieza a hablar antes de terminar de pensar. A cambio, tu servidor tiene que
										aceptar peticiones desde esta web: en Ollama es <code>OLLAMA_ORIGINS</code>, en
										LM Studio el interruptor de CORS. Si abres Sandy por <code>https://</code>, el
										navegador bloqueará una URL <code>http://</code> que no sea{' '}
										<code>localhost</code>.
									</p>
								</div>
							</div>
						</TabsContent>
						<TabsContent value='webgpu'>
							<div className='space-y-3 pt-4'>
								<div className='rounded-xl border border-violet-500/30 bg-violet-500/5 p-3 text-sm'>
									<p className='font-medium text-violet-700 dark:text-violet-300'>
										Modelo local en tu equipo
									</p>
									<p className='mt-1 text-muted-foreground'>
										La inferencia ocurre en este navegador. Selecciona calidad y tamaño; la primera
										descarga puede tardar. La voz no se manda al servidor; el perfil de personalidad
										se carga desde SandyCore.
									</p>
								</div>
								<div className='space-y-2'>
									<Label htmlFor='local_browser_model'>Modelo para descargar</Label>
									<select
										id='local_browser_model'
										value={browserModelId}
										onChange={(event) => selectLocalBrowserModel(event.target.value)}
										className='flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
									>
										{LOCAL_BROWSER_MODELS.map((model) => (
											<option
												key={model.id}
												value={model.id}
												disabled={Boolean(model.webGpuOnly && !browserSupportsWebGpu)}
											>
												{model.name} · {model.download}
												{model.webGpuOnly ? ' · requiere WebGPU' : ''}
												{isCheckingModelCache
													? ' · comprobando caché'
													: cacheInventoryError
														? ' · estado no disponible'
														: hasCheckedModelCache
															? cachedModelIds.includes(model.id)
																? ' · guardado'
																: partialCacheModelIds.includes(model.id)
																	? ' · parcial'
																	: ' · por descargar'
															: ''}
											</option>
										))}
									</select>
									{!browserSupportsWebGpu &&
										LOCAL_BROWSER_MODELS.some((model) => model.webGpuOnly) && (
											<p className='text-muted-foreground text-xs'>
												Las opciones que requieren WebGPU están desactivadas en este navegador.
											</p>
										)}
									<p className='text-muted-foreground text-xs'>
										{selectedBrowserModel.description} El modelo se guarda en este navegador.
										{browserModelId.includes('gemma') &&
											' Gemma tiene condiciones de uso de Google.'}
									</p>
									{browserStorage && browserStorageAvailable !== null && (
										<div
											className={`rounded-lg border px-3 py-2 text-xs ${storageMayBeTight ? 'border-amber-500/30 bg-amber-500/5' : 'border-border/70 bg-background/50'}`}
											aria-live='polite'
										>
											<p className='font-medium'>
												Margen estimado para este sitio:{' '}
												{formatStorageSize(browserStorageAvailable)}
											</p>
											<p className='mt-1 text-muted-foreground'>
												Uso actual {formatStorageSize(browserStorage.usage)} de{' '}
												{formatStorageSize(browserStorage.quota)} de cuota del navegador. La
												descarga indicada es aproximada.
											</p>
											{browserStorage.persisted !== null && (
												<div className='mt-2 flex flex-wrap items-center justify-between gap-2'>
													<p className='text-muted-foreground'>
														{browserStorage.persisted
															? 'Protección contra limpieza automática activada.'
															: 'El navegador podría limpiar la caché si necesita espacio.'}
													</p>
													{!browserStorage.persisted &&
														typeof navigator !== 'undefined' &&
														typeof navigator.storage?.persist === 'function' && (
															<Button
																type='button'
																variant='outline'
																size='sm'
																onClick={() => void requestPersistentBrowserStorage()}
																disabled={isRequestingPersistentStorage}
															>
																{isRequestingPersistentStorage
																	? 'Solicitando…'
																	: 'Proteger la caché'}
															</Button>
														)}
												</div>
											)}
											{storagePersistenceNotice && (
												<output className='mt-2 block text-muted-foreground'>
													{storagePersistenceNotice}
												</output>
											)}
											{storageMayBeTight && (
												<p className='mt-1 text-amber-700 dark:text-amber-300'>
													El margen podría ser insuficiente para este modelo. Puedes borrar
													descargas anteriores.
												</p>
											)}
										</div>
									)}
								</div>
								{browserSupportsWebGpu ? (
									<div className='space-y-2'>
										<p className='text-emerald-600 text-xs dark:text-emerald-400'>
											WebGPU disponible en este navegador.
										</p>
										{modelStatusCard}
										{localModelReady && (
											<div className='flex flex-col gap-2 rounded-xl border bg-background/60 p-3 sm:flex-row sm:items-center sm:justify-between'>
												<div className='space-y-1'>
													<p className='font-medium text-sm'>Almacenamiento del modelo</p>
													<p className='text-muted-foreground text-xs'>
														Elimina esta descarga para liberar espacio. Se volverá a bajar cuando la
														necesites.
													</p>
												</div>
												<Button
													type='button'
													variant='outline'
													onClick={() => setModelToClear(browserModelId)}
													disabled={isClearingBrowserModel || isTestingModel}
													className='shrink-0'
												>
													{clearingBrowserModelId === browserModelId ? (
														<LoaderCircle className='size-4 animate-spin' />
													) : (
														<Trash2 className='size-4' />
													)}
													{clearingBrowserModelId === browserModelId
														? 'Eliminando…'
														: 'Eliminar descarga'}
												</Button>
											</div>
										)}
										{localModelReady && (
											<div className='space-y-2 rounded-xl border bg-background/60 p-3'>
												<div className='space-y-1'>
													<Label htmlFor='local_model_test_prompt'>Probar personalidad</Label>
													<p className='text-muted-foreground text-xs'>
														Genera texto aquí mismo, sin iniciar servicios ni enviar voz.
													</p>
												</div>
												<div className='flex flex-col gap-2 sm:flex-row'>
													<Input
														id='local_model_test_prompt'
														value={modelTestPrompt}
														onChange={(event) => setModelTestPrompt(event.target.value)}
														placeholder='Escribe un mensaje para probar el modelo'
														maxLength={500}
													/>
													<Button
														type='button'
														variant='outline'
														onClick={() => void runLocalModelPreview()}
														disabled={isTestingModel || !modelTestPrompt.trim()}
													>
														{isTestingModel && <LoaderCircle className='size-4 animate-spin' />}
														{isTestingModel ? 'Probando…' : 'Probar respuesta'}
													</Button>
													{isTestingModel && (
														<Button
															type='button'
															variant='outline'
															onClick={() => {
																modelTestController.current?.abort();
																setModelTestResponse('');
																setModelTestNotice('Prueba detenida.');
															}}
														>
															Detener
														</Button>
													)}
												</div>
												{modelTestResponse && (
													<p
														className='whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm'
														aria-live='polite'
													>
														{modelTestResponse}
													</p>
												)}
												{modelTestError && (
													<p className='text-destructive text-xs' role='alert'>
														{modelTestError}
													</p>
												)}
												{modelTestNotice && (
													<output className='text-muted-foreground text-xs'>
														{modelTestNotice}
													</output>
												)}
											</div>
										)}
									</div>
								) : (
									<p className='text-amber-600 text-xs dark:text-amber-400'>
										WebGPU no está disponible. Usa Chrome o Edge reciente en un navegador seguro o
										selecciona Ollama / API local.
									</p>
								)}
								{modelCacheNotice && (
									<output className='text-muted-foreground text-xs'>{modelCacheNotice}</output>
								)}
								<div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/40 p-3'>
									<div className='space-y-1'>
										<p className='font-medium text-sm'>Limpiar todas las descargas</p>
										<p className='text-muted-foreground text-xs'>
											Libera espacio de los modelos del catálogo de Sandy en este navegador.
										</p>
									</div>
									<Button
										type='button'
										variant='outline'
										onClick={() => setClearAllModelsDialogOpen(true)}
										disabled={
											isClearingAllBrowserModels ||
											isClearingBrowserModel ||
											isTestingModel ||
											localModelDownloading ||
											localModelPreparing ||
											localModelOptimizing ||
											localModelCancelling
										}
									>
										{isClearingAllBrowserModels ? (
											<LoaderCircle className='size-4 animate-spin' />
										) : (
											<Trash2 className='size-4' />
										)}
										{isClearingAllBrowserModels ? 'Eliminando…' : 'Eliminar todas'}
									</Button>
								</div>
								<div
									className='space-y-2 rounded-xl border border-border/70 bg-background/40 p-3'
									aria-live='polite'
								>
									<div className='flex items-center justify-between gap-3'>
										<p className='font-medium text-sm'>Modelos guardados</p>
										{isCheckingModelCache && (
											<LoaderCircle className='size-3.5 animate-spin text-muted-foreground' />
										)}
									</div>
									{cacheInventoryError ? (
										<div className='flex flex-wrap items-center justify-between gap-2'>
											<output className='text-muted-foreground text-xs'>
												{cacheInventoryError}
											</output>
											<Button
												type='button'
												variant='outline'
												size='sm'
												onClick={() => setStorageRefresh((value) => value + 1)}
												disabled={isCheckingModelCache}
											>
												{isCheckingModelCache && <LoaderCircle className='size-3.5 animate-spin' />}
												Reintentar
											</Button>
										</div>
									) : cachedModelIds.length > 0 || partialCacheModelIds.length > 0 ? (
										<div className='space-y-1.5'>
											{LOCAL_BROWSER_MODELS.filter(
												(model) =>
													cachedModelIds.includes(model.id) ||
													partialCacheModelIds.includes(model.id),
											).map((model) => (
												<div
													key={model.id}
													className='flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/50 px-2.5 py-1.5'
												>
													<div className='min-w-0'>
														<p className='truncate font-medium text-xs'>{model.name}</p>
														<p className='text-[11px] text-muted-foreground'>
															{partialCacheModelIds.includes(model.id)
																? 'Descarga parcial · '
																: 'Descarga completa · '}
															~{model.download.replace(/^~/, '')}
														</p>
													</div>
													<Button
														type='button'
														variant='ghost'
														size='sm'
														onClick={() => setModelToClear(model.id)}
														disabled={
															isClearingBrowserModel ||
															isClearingAllBrowserModels ||
															isTestingModel ||
															localModelBusy
														}
														aria-label={`Eliminar descarga de ${model.name}`}
													>
														{clearingBrowserModelId === model.id ? (
															<LoaderCircle className='size-4 animate-spin' />
														) : (
															<Trash2 className='size-4' />
														)}
														<span className='sr-only'>Eliminar</span>
													</Button>
												</div>
											))}
										</div>
									) : !isCheckingModelCache && failedCacheModelIds.length === 0 ? (
										<p className='text-muted-foreground text-xs'>
											No hay descargas completas del catálogo.
										</p>
									) : null}
									{failedCacheModelIds.length > 0 && (
										<p className='text-muted-foreground text-xs'>
											No se pudo comprobar:{' '}
											{failedCacheModelIds
												.map(
													(id) => LOCAL_BROWSER_MODELS.find((model) => model.id === id)?.name ?? id,
												)
												.join(', ')}
										</p>
									)}
								</div>
							</div>
						</TabsContent>
					</Tabs>
				</TabsContent>
			</Tabs>

			<div className='space-y-3 pt-4'>
				<div className='space-y-1'>
					<Label>Activación en el chat</Label>
					<p className='text-muted-foreground text-xs'>
						Decide cuándo responde el bot en Twitch, YouTube y Kick. La moderación se aplica siempre
						a todos los mensajes.
					</p>
				</div>

				<Tabs
					value={form.chat_trigger_mode}
					onValueChange={(value) => updateChatTriggerMode(value as ChatTriggerMode)}
					className='w-full'
				>
					<TabsList className='w-full'>
						<TabsTrigger id='chat_trigger_batch' value='batch' className='flex-1 gap-1.5'>
							<Layers className='size-3.5' />
							Por mensajes
						</TabsTrigger>
						<TabsTrigger id='chat_trigger_command' value='command' className='flex-1 gap-1.5'>
							<Terminal className='size-3.5' />
							Por comando
						</TabsTrigger>
					</TabsList>

					<TabsContent value='batch'>
						<div className='space-y-2 pt-3'>
							<Label htmlFor='chunk_size'>Mensajes de chat por respuesta</Label>
							<Input
								id='chunk_size'
								type='number'
								min={1}
								max={10}
								placeholder='3'
								value={form.chunk_size}
								onChange={(event) => updateChunkSize(event.target.value)}
							/>
							<p className='text-muted-foreground text-xs'>
								Cuántos mensajes del chat se agrupan antes de pedirle una respuesta a la IA. Con 1
								responde a cada mensaje; subirlo reduce el gasto de tokens y el spam en directos con
								mucho movimiento. Entre 1 y 10.
							</p>
						</div>
					</TabsContent>

					<TabsContent value='command'>
						<div className='space-y-2 pt-3'>
							<Label htmlFor='chat_command'>Comando de activación</Label>
							<Input
								id='chat_command'
								type='text'
								placeholder={DEFAULT_CHAT_COMMAND}
								maxLength={32}
								autoComplete='off'
								spellCheck={false}
								className='font-mono'
								value={form.chat_command}
								onChange={(event) => updateChatCommand(event.target.value)}
							/>
							<div className='rounded-xl border border-border/70 bg-background/60 p-3 text-xs'>
								<p className='text-muted-foreground'>Ejemplo en el chat:</p>
								<p className='mt-1 font-mono'>
									<span className='text-primary'>{previewCommand}</span> hola, ¿cómo estás?
								</p>
								<p className='mt-2 text-muted-foreground'>
									La IA recibe solo «hola, ¿cómo estás?». Responde a cada mensaje que empiece por el
									comando e ignora el resto; la agrupación por mensajes queda desactivada.
								</p>
							</div>
						</div>
					</TabsContent>
				</Tabs>
			</div>

			<div className='space-y-3 rounded-xl border border-border/70 bg-background/50 p-3.5'>
				<div className='flex items-center justify-between gap-4'>
					<div className='space-y-1'>
						<p className='font-medium text-sm'>Memoria temporal de conversación</p>
						<p className='max-w-2xl text-muted-foreground text-xs leading-relaxed'>
							Mantiene los últimos turnos para que Sandy siga el hilo. Se incluyen en las
							solicitudes al proveedor de IA seleccionado; no se guardan en la base de datos y se
							borran al reiniciar.
						</p>
					</div>
					<Switch
						aria-label='Activar memoria temporal de conversación'
						checked={form.conversation_memory_enabled}
						onCheckedChange={updateConversationMemoryEnabled}
					/>
				</div>
				<ConversationMemoryControls />
			</div>

			<div className='flex flex-wrap gap-2 pt-1'>
				<Badge
					variant='outline'
					className='border-border/70 bg-background/60 text-muted-foreground'
				>
					{PROVIDER_LABELS[form.ai_provider]}
				</Badge>
			</div>
			<Dialog open={clearAllModelsDialogOpen} onOpenChange={setClearAllModelsDialogOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>¿Eliminar todas las descargas locales?</DialogTitle>
						<DialogDescription>
							Se borrarán los modelos descargados del catálogo de Sandy en este navegador. La
							próxima vez que uses uno, tendrás que descargarlo de nuevo. No se eliminan cachés de
							modelos ajenos al catálogo.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<DialogClose asChild>
							<Button type='button' variant='outline' disabled={isClearingAllBrowserModels}>
								Cancelar
							</Button>
						</DialogClose>
						<Button
							type='button'
							variant='destructive'
							onClick={() => void removeAllLocalBrowserModels()}
							disabled={isClearingAllBrowserModels}
						>
							{isClearingAllBrowserModels && <LoaderCircle className='size-4 animate-spin' />}
							{isClearingAllBrowserModels ? 'Eliminando…' : 'Eliminar descargas'}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<Dialog
				open={modelToClear !== null}
				onOpenChange={(open) => {
					if (!open && !isClearingBrowserModel) setModelToClear(null);
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							¿Eliminar la descarga de {pendingBrowserModelClear?.name ?? 'este modelo'}?
						</DialogTitle>
						<DialogDescription>
							Se borrarán aproximadamente{' '}
							{pendingBrowserModelClear?.download.replace(/^~/, '') ?? 'los archivos'} de la caché
							de este navegador. Para volver a usar el modelo, tendrás que descargarlo otra vez.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<DialogClose asChild>
							<Button type='button' variant='outline' disabled={isClearingBrowserModel}>
								Cancelar
							</Button>
						</DialogClose>
						<Button
							type='button'
							variant='destructive'
							onClick={() => void confirmRemoveLocalBrowserModel()}
							disabled={
								!pendingBrowserModelClear ||
								isClearingBrowserModel ||
								isTestingModel ||
								localModelBusy
							}
						>
							{isClearingBrowserModel && <LoaderCircle className='size-4 animate-spin' />}
							{isClearingBrowserModel ? 'Eliminando…' : 'Eliminar descarga'}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</SettingsSectionCard>
	);
}
