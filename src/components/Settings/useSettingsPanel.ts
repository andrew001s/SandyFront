import { isValidLocalAiUrl } from '@/api/localAi';
import { stop } from '@/api/sandycore';
import { type SettingsUpdate, saveSettings } from '@/api/settings';
import {
	CHAT_COMMAND_MAX_LENGTH,
	DEFAULT_CHAT_COMMAND,
	initialSettingsFormState,
	normalizeSettings,
	sortOpenRouterModels,
} from '@/components/Settings/settings.constants';
import type {
	ChatTriggerMode,
	OpenRouterModel,
	OpenRouterSort,
	SettingsFormState,
} from '@/components/Settings/settings.types';
import { useAppSettings } from '@/context/AppSettingsContext';
import { type AiProvider, getStoredAiProvider, storeAiProvider } from '@/lib/ai-provider';
import { toBannedContentPayload } from '@/lib/banned-content';
import { DEFAULT_FEATURE_FLAGS } from '@/lib/feature-flags';
import {
	type LocalAiMode,
	getStoredLocalAiMode,
	isBrowserWebGpuAvailable,
	resolveLocalAiSettings,
	storeLocalAiMode,
	storeLocalAiSettings,
} from '@/lib/local-ai-config';
import { type SandyCoreConfig, normalizeSandyCoreConfig } from '@/lib/sandycore-config';
import { getStoredSttProvider, storeSttProvider } from '@/lib/stt-provider';
import { type TtsProvider, getStoredTtsProvider, storeTtsProvider } from '@/lib/tts-provider';
import { useAuth } from '@clerk/nextjs';
import posthog from 'posthog-js';
import { type UIEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

export function useSettingsPanel() {
	const { getToken } = useAuth();
	const { settings, isLoading: settingsLoading, refreshSettings } = useAppSettings();
	const [form, setForm] = useState<SettingsFormState>(initialSettingsFormState);
	const [isSaving, setIsSaving] = useState(false);
	const [isStopping, setIsStopping] = useState(false);
	const [isOpenRouterModalOpen, setIsOpenRouterModalOpen] = useState(false);
	const [openRouterSearch, setOpenRouterSearch] = useState('');
	const [openRouterSort, setOpenRouterSort] = useState<OpenRouterSort>('most-popular');
	const [openRouterModels, setOpenRouterModels] = useState<OpenRouterModel[]>([]);
	const [visibleOpenRouterCount, setVisibleOpenRouterCount] = useState(24);
	const [isLoadingModels, setIsLoadingModels] = useState(false);
	const [openRouterModelError, setOpenRouterModelError] = useState<string | null>(null);
	const [isAzureRegionOpen, setIsAzureRegionOpen] = useState(false);
	const [isAzureLanguageOpen, setIsAzureLanguageOpen] = useState(false);
	const [isOpenRouterSortOpen, setIsOpenRouterSortOpen] = useState(false);
	const [browserSupportsNativeSpeech, setBrowserSupportsNativeSpeech] = useState(false);
	const [localAiMode, setLocalAiMode] = useState<LocalAiMode>('api');
	const [sandyConfig, setSandyConfig] = useState<SandyCoreConfig>({
		feature_flags: { ...DEFAULT_FEATURE_FLAGS },
		banned_content: {},
	});
	const [sandyHasLocalChanges, setSandyHasLocalChanges] = useState(false);

	const handleSandyConfigChange = useCallback((next: SandyCoreConfig) => {
		setSandyConfig(next);
		setSandyHasLocalChanges(true);
	}, []);

	const geminiState = form.gemini_api_key ? 'Configurado' : 'Pendiente';
	const localAiState =
		localAiMode === 'webgpu'
			? isBrowserWebGpuAvailable()
				? 'Configurado'
				: 'No compatible'
			: isValidLocalAiUrl(form.local_api_url)
				? 'Configurado'
				: 'Pendiente';
	const openRouterState =
		form.openrouter_api_key && form.openrouter_model ? 'Configurado' : 'Pendiente';
	const speechState =
		form.stt_provider === 'local'
			? 'Configurado'
			: form.stt_provider === 'browser'
				? browserSupportsNativeSpeech
					? 'Configurado'
					: 'No compatible'
				: form.azure_speech_key && form.azure_region && form.language
					? 'Configurado'
					: 'Pendiente';
	const fishState =
		form.tts_provider === 'edge_tts'
			? 'Gratuito (Listo)'
			: form.tts_provider === 'local_tts'
				? form.local_api_url
					? 'Configurado'
					: 'Pendiente'
				: form.fish_audio_key && form.voice_id
					? 'Configurado'
					: 'Pendiente';
	const visibleOpenRouterModels = useMemo(
		() => openRouterModels.slice(0, visibleOpenRouterCount),
		[openRouterModels, visibleOpenRouterCount],
	);

	useEffect(() => {
		setForm(normalizeSettings(settings));
		const storedStt = getStoredSttProvider();
		const storedAi = getStoredAiProvider();
		const storedLocal = resolveLocalAiSettings(settings);
		setLocalAiMode(getStoredLocalAiMode());
		const storedTts = getStoredTtsProvider();

		setForm((current) => ({
			...current,
			stt_provider: storedStt ?? current.stt_provider,
			ai_provider: storedAi ?? current.ai_provider,
			tts_provider: storedTts ?? current.tts_provider,
			local_api_url: storedLocal.baseUrl || current.local_api_url,
			local_model: storedLocal.model || current.local_model,
		}));
	}, [settings]);

	useEffect(() => {
		if (!sandyHasLocalChanges && settings) {
			setSandyConfig(normalizeSandyCoreConfig(settings));
		}
	}, [sandyHasLocalChanges, settings]);

	useEffect(() => {
		const speechWindow = window as Window & {
			SpeechRecognition?: unknown;
			webkitSpeechRecognition?: unknown;
			mozSpeechRecognition?: unknown;
			msSpeechRecognition?: unknown;
		};
		const supported = Boolean(
			speechWindow.SpeechRecognition ||
				speechWindow.webkitSpeechRecognition ||
				speechWindow.mozSpeechRecognition ||
				speechWindow.msSpeechRecognition,
		);
		setBrowserSupportsNativeSpeech(supported);
	}, []);

	const loadOpenRouterModels = useCallback(
		async (query: string, sort: OpenRouterSort = openRouterSort) => {
			try {
				setIsLoadingModels(true);
				setOpenRouterModelError(null);

				const apiSort = sort === 'free-only' ? 'most-popular' : sort;
				const params = new URLSearchParams({
					output_modalities: 'text',
					sort: apiSort,
				});

				if (query.trim()) {
					params.set('q', query.trim());
				}

				const response = await fetch(`https://openrouter.ai/api/v1/models?${params.toString()}`, {
					headers: form.openrouter_api_key
						? {
								Authorization: `Bearer ${form.openrouter_api_key}`,
							}
						: undefined,
				});

				if (!response.ok) {
					throw new Error(`OpenRouter respondió ${response.status}`);
				}

				const data = (await response.json()) as { data?: OpenRouterModel[] };
				const models = sortOpenRouterModels(
					(data.data ?? []).filter(
						(model) =>
							model.architecture?.output_modalities?.includes('text') ||
							model.architecture?.modality === 'text->text',
					),
					sort,
				).slice(0, 120);

				setOpenRouterModels(models);
				setVisibleOpenRouterCount(24);
			} catch (error) {
				console.error('Error al cargar modelos de OpenRouter:', error);
				setOpenRouterModelError('No se pudieron cargar los modelos de OpenRouter.');
				setOpenRouterModels([]);
				setVisibleOpenRouterCount(24);
			} finally {
				setIsLoadingModels(false);
			}
		},
		[form.openrouter_api_key, openRouterSort],
	);

	useEffect(() => {
		if (isOpenRouterModalOpen && form.ai_provider === 'openrouter') {
			void loadOpenRouterModels('', openRouterSort);
		}
	}, [isOpenRouterModalOpen, form.ai_provider, openRouterSort, loadOpenRouterModels]);

	useEffect(() => {
		if (!isOpenRouterModalOpen) {
			setIsOpenRouterSortOpen(false);
			setIsAzureRegionOpen(false);
			setIsAzureLanguageOpen(false);
			setOpenRouterModelError(null);
		}
	}, [isOpenRouterModalOpen]);

	const updateField = useCallback(
		(
			field: keyof SettingsFormState,
			value:
				| string
				| NonNullable<SettingsFormState['smart_chat']>
				| NonNullable<SettingsFormState['long_memory']>,
		) => {
			setForm((current) => ({
				...current,
				[field]: value,
			}));
		},
		[],
	);

	const updateConversationMemoryEnabled = useCallback((enabled: boolean) => {
		setForm((current) => ({ ...current, conversation_memory_enabled: enabled }));
	}, []);

	const updateLocalAiMode = useCallback((value: LocalAiMode) => {
		storeLocalAiMode(value);
		setLocalAiMode(value);
	}, []);

	const updateSttProvider = useCallback((value: 'azure' | 'browser' | 'local') => {
		storeSttProvider(value);
		setForm((current) => ({
			...current,
			stt_provider: value,
		}));
	}, []);

	const updateTtsProvider = useCallback((value: TtsProvider) => {
		storeTtsProvider(value);
		setForm((current) => ({
			...current,
			tts_provider: value,
		}));
	}, []);

	// El backend acota a 1..10; aquí se recorta igual para que el input no
	// muestre un valor que el servidor va a rechazar en silencio.
	const updateChunkSize = useCallback((value: string) => {
		const parsed = Number(value);
		setForm((current) => ({
			...current,
			chunk_size: Number.isFinite(parsed)
				? Math.min(10, Math.max(1, Math.floor(parsed)))
				: current.chunk_size,
		}));
	}, []);

	const updateChatTriggerMode = useCallback((value: ChatTriggerMode) => {
		setForm((current) => ({
			...current,
			chat_trigger_mode: value,
		}));
	}, []);

	// Una sola palabra sin espacios: el backend toma lo que haya antes del
	// primer espacio, así que se recorta aquí para que la vista previa no mienta.
	const updateChatCommand = useCallback((value: string) => {
		setForm((current) => ({
			...current,
			chat_command: value.replace(/\s+/g, '').slice(0, CHAT_COMMAND_MAX_LENGTH),
		}));
	}, []);

	const handleStopService = useCallback(async () => {
		try {
			setIsStopping(true);
			await stop(false);
			toast.success('Servicios pausados');
		} catch (error) {
			console.error('Error al detener servicios:', error);
			toast.error('No se pudieron detener los servicios');
		} finally {
			setIsStopping(false);
		}
	}, []);

	const handleProviderChange = useCallback((value: AiProvider) => {
		storeAiProvider(value);
		setForm((current) => ({
			...current,
			ai_provider: value,
			gemini_api_key: value === 'gemini' ? current.gemini_api_key : '',
			openrouter_api_key: value === 'openrouter' ? current.openrouter_api_key : '',
			openrouter_model: value === 'openrouter' ? current.openrouter_model : '',
			local_api_url: value === 'local' ? current.local_api_url : '',
			local_model: value === 'local' ? current.local_model : '',
		}));
	}, []);

	const handlePickOpenRouterModel = useCallback((model: OpenRouterModel) => {
		setForm((current) => ({
			...current,
			openrouter_model: model.id,
		}));
		setIsOpenRouterModalOpen(false);
	}, []);

	const handleSearchOpenRouterModels = useCallback(async () => {
		await loadOpenRouterModels(openRouterSearch, openRouterSort);
	}, [loadOpenRouterModels, openRouterSearch, openRouterSort]);

	const handleOpenRouterSortChange = useCallback(
		(value: OpenRouterSort) => {
			setOpenRouterSort(value);
			if (isOpenRouterModalOpen) {
				void loadOpenRouterModels(openRouterSearch, value);
			}
		},
		[isOpenRouterModalOpen, loadOpenRouterModels, openRouterSearch],
	);

	const handleOpenRouterScroll = useCallback(
		(event: UIEvent<HTMLDivElement>) => {
			const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
			const distanceToBottom = scrollHeight - scrollTop - clientHeight;

			if (
				distanceToBottom < 180 &&
				visibleOpenRouterCount < openRouterModels.length &&
				!isLoadingModels
			) {
				setVisibleOpenRouterCount((current) => Math.min(current + 24, openRouterModels.length));
			}
		},
		[isLoadingModels, openRouterModels.length, visibleOpenRouterCount],
	);

	const handleSave = useCallback(async () => {
		try {
			setIsSaving(true);
			const token = await getToken();

			const payload: SettingsUpdate = {
				ai_provider: form.ai_provider,
				gemini_api_key: form.ai_provider === 'gemini' ? form.gemini_api_key : '',
				openrouter_api_key: form.ai_provider === 'openrouter' ? form.openrouter_api_key : '',
				openrouter_model: form.ai_provider === 'openrouter' ? form.openrouter_model : '',
				local_api_url: form.ai_provider === 'local' ? form.local_api_url.trim() : '',
				local_model: form.ai_provider === 'local' ? form.local_model.trim() : '',
				stt_provider: form.stt_provider,
				tts_provider: form.tts_provider,
				azure_speech_key: form.azure_speech_key,
				azure_region: form.azure_region,
				language: form.language || 'es-ES',
				fish_audio_key: form.fish_audio_key,
				voice_id: form.voice_id,
				persona_profile: sandyConfig.persona_profile,
				...toBannedContentPayload(sandyConfig.banned_content),
				chunk_size: form.chunk_size,
				chat_trigger_mode: form.chat_trigger_mode,
				smart_chat: form.smart_chat,
				chat_command: form.chat_command.trim() || DEFAULT_CHAT_COMMAND,
				long_memory: form.long_memory,
				conversation_memory_enabled: form.conversation_memory_enabled,
			};

			// El backend no devuelve estos campos, así que se conservan en el navegador.
			storeLocalAiSettings({
				baseUrl: form.ai_provider === 'local' ? form.local_api_url : '',
				model: form.ai_provider === 'local' ? form.local_model : '',
			});
			storeTtsProvider(form.tts_provider);

			await saveSettings(payload, { token });
			await refreshSettings();
			posthog.capture('settings_saved', {
				ai_provider: form.ai_provider,
				stt_provider: form.stt_provider,
				tts_provider: form.tts_provider,
			});
			setSandyHasLocalChanges(false);
			toast.success('Ajustes guardados');
		} catch (error) {
			console.error('Error al guardar settings:', error);
			toast.error('No se pudieron guardar los ajustes');
		} finally {
			setIsSaving(false);
		}
	}, [form, getToken, refreshSettings, sandyConfig]);

	const isBusy = settingsLoading || isSaving;

	return {
		form,
		isSaving,
		isStopping,
		isBusy,
		settingsLoading,
		browserSupportsNativeSpeech,
		sandyConfig,
		geminiState,
		localAiState,
		localAiMode,
		browserSupportsWebGpu: isBrowserWebGpuAvailable(),
		openRouterState,
		speechState,
		fishState,
		visibleOpenRouterModels,
		visibleOpenRouterCount,
		openRouterSearch,
		setOpenRouterSearch,
		openRouterSort,
		handleOpenRouterSortChange,
		openRouterModels,
		isLoadingModels,
		openRouterModelError,
		isOpenRouterModalOpen,
		setIsOpenRouterModalOpen,
		isAzureRegionOpen,
		setIsAzureRegionOpen,
		isAzureLanguageOpen,
		setIsAzureLanguageOpen,
		isOpenRouterSortOpen,
		setIsOpenRouterSortOpen,
		handleSandyConfigChange,
		updateField,
		updateConversationMemoryEnabled,
		updateLocalAiMode,
		updateSttProvider,
		updateTtsProvider,
		updateChunkSize,
		updateChatTriggerMode,
		updateChatCommand,
		handleStopService,
		handleProviderChange,
		handlePickOpenRouterModel,
		handleSearchOpenRouterModels,
		loadOpenRouterModels,
		handleOpenRouterScroll,
		handleSave,
	};
}
