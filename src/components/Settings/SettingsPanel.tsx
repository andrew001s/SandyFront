'use client';

import { OpenRouterModelDialog } from '@/components/Settings/OpenRouterModelDialog';
import { SandyCoreConfigPanel } from '@/components/Settings/SandyCoreConfigPanel';
import { SettingsHeader } from '@/components/Settings/SettingsHeader';
import { AiProviderSection } from '@/components/Settings/sections/AiProviderSection';
import { ServiceLifecycleSection } from '@/components/Settings/sections/ServiceLifecycleSection';
import { SpeechSection } from '@/components/Settings/sections/SpeechSection';
import { VoiceSection } from '@/components/Settings/sections/VoiceSection';
import { azureLanguages, azureRegions } from '@/components/Settings/settings.constants';
import { useSettingsPanel } from '@/components/Settings/useSettingsPanel';
import { SettingsSkeleton } from '@/components/loading/dashboard-skeletons';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useServiceStatus } from '@/hooks/useServiceStatus';
import type { SavedCharacterProfile } from '@/lib/character-profiles';
import { storeEdgeTtsConfig, storeLocalTtsConfig } from '@/lib/tts-provider';
import { Lock } from 'lucide-react';
import { Bot, Cpu, Mic, Power, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LiveAutonomy } from './LiveAutonomy';

const SETTINGS_TABS = ['sandy', 'ai', 'voice', 'speech', 'services'] as const;

type SettingsTab = (typeof SETTINGS_TABS)[number];

const resolveTab = (value?: string): SettingsTab =>
	SETTINGS_TABS.includes(value as SettingsTab) ? (value as SettingsTab) : 'sandy';

export function SettingsPanel({ defaultTab }: { defaultTab?: string } = {}) {
	const [activeTab, setActiveTab] = useState<SettingsTab>(() => resolveTab(defaultTab));
	const [voiceSettingsRevision, setVoiceSettingsRevision] = useState(0);

	// El tab llega por query param (?tab=ai) desde los accesos directos del modal
	// de micrófono, así que se sincroniza si la URL cambia sin desmontar el panel.
	useEffect(() => {
		setActiveTab(resolveTab(defaultTab));
	}, [defaultTab]);

	const {
		form,
		isSaving,
		isStopping,
		isBusy,
		settingsLoading,
		sandyConfig,
		geminiState,
		localAiState,
		localAiMode,
		browserSupportsWebGpu,
		openRouterState,
		speechState,
		fishState,
		browserSupportsNativeSpeech,
		isOpenRouterModalOpen,
		setIsOpenRouterModalOpen,
		openRouterSearch,
		setOpenRouterSearch,
		openRouterSort,
		handleOpenRouterSortChange,
		isOpenRouterSortOpen,
		setIsOpenRouterSortOpen,
		isAzureRegionOpen,
		setIsAzureRegionOpen,
		isAzureLanguageOpen,
		setIsAzureLanguageOpen,
		updateField,
		updateConversationMemoryEnabled,
		updateLocalAiMode,
		updateSttProvider,
		updateTtsProvider,
		updateChunkSize,
		updateChatTriggerMode,
		updateChatCommand,
		handleSandyConfigChange,
		handleStopService,
		handleProviderChange,
		handlePickOpenRouterModel,
		loadOpenRouterModels,
		openRouterModelError,
		isLoadingModels,
		openRouterModels,
		visibleOpenRouterModels,
		visibleOpenRouterCount,
		handleOpenRouterScroll,
		handleSave,
	} = useSettingsPanel();

	// Todos los hooks van antes del primer return: si este se llamara después del
	// esqueleto, React vería un número de hooks distinto en cada render.
	//
	// El estado sale del backend, no de StatusContext: ese booleano vive en
	// localStorage y lo escriben también la conexión de Twitch y la reconexión de
	// perfil, así que estaba en true con el servicio parado y bloqueaba el formulario.
	const { isRunning: serviceRunning, serviceStatus } = useServiceStatus();
	const connected = Object.entries(serviceStatus?.platforms ?? {})
		.filter(([, platform]) => platform?.connected)
		.map(([name]) => name);
	const applyCharacterProfile = (profile: SavedCharacterProfile) => {
		updateTtsProvider(profile.tts_provider);
		updateField('voice_id', profile.voice_id ?? '');
		if (profile.language) updateField('language', profile.language);
		if (profile.edge_tts) storeEdgeTtsConfig(profile.edge_tts);
		if (profile.local_tts_voice) storeLocalTtsConfig({ voice: profile.local_tts_voice });
		setVoiceSettingsRevision((revision) => revision + 1);
	};

	if (settingsLoading) {
		return <SettingsSkeleton />;
	}

	// Cambiar el modelo, la voz o la personalidad con el servicio en marcha deja
	// la sesión a medias: parte de la conversación con una configuración y parte
	// con otra. Se bloquea el formulario entero hasta que se pause.
	const locked = serviceRunning;

	return (
		<div>
			<section className='space-y-4'>
				{locked && (
					<div className='flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-700 dark:text-amber-400'>
						<Lock className='mt-0.5 size-4 shrink-0' />
						<p className='text-sm'>
							Puedes ajustar las conversaciones autónomas en directo. Para cambiar los demás
							ajustes, pausa la VTuber.
						</p>
					</div>
				)}
				{locked && <LiveAutonomy connected={connected} />}
				<SettingsHeader isBusy={isBusy || locked} isSaving={isSaving} onSave={handleSave} />

				<fieldset disabled={locked} className='contents'>
					<Tabs
						value={activeTab}
						onValueChange={(value) => setActiveTab(resolveTab(value))}
						className='space-y-4'
					>
						<TabsList className='grid h-auto w-full grid-cols-3 gap-1.5 rounded-lg border border-border/70 bg-card p-1.5 lg:h-10 lg:grid-cols-5 lg:gap-1 lg:p-1'>
							<TabsTrigger
								value='sandy'
								className='flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-1 font-medium font-sans text-xs transition-colors data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary lg:h-8 lg:min-h-0 lg:flex-row lg:gap-1.5 lg:px-2 lg:py-0'
							>
								<Cpu className='size-3.5 shrink-0 text-primary' />
								<span>Personalidad</span>
							</TabsTrigger>
							<TabsTrigger
								value='ai'
								className='flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-1 font-medium font-sans text-xs transition-colors data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary lg:h-8 lg:min-h-0 lg:flex-row lg:gap-1.5 lg:px-2 lg:py-0'
							>
								<Bot className='size-3.5 shrink-0 text-primary' />
								<span>Modelos IA</span>
							</TabsTrigger>
							<TabsTrigger
								value='voice'
								className='flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-1 font-medium font-sans text-xs transition-colors data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary lg:h-8 lg:min-h-0 lg:flex-row lg:gap-1.5 lg:px-2 lg:py-0'
							>
								<Volume2 className='size-3.5 shrink-0 text-primary' />
								<span>Voz</span>
							</TabsTrigger>
							<TabsTrigger
								value='speech'
								className='flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-1 font-medium font-sans text-xs transition-colors data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary lg:h-8 lg:min-h-0 lg:flex-row lg:gap-1.5 lg:px-2 lg:py-0'
							>
								<Mic className='size-3.5 shrink-0 text-primary' />
								<span>Micrófono</span>
							</TabsTrigger>
							<TabsTrigger
								value='services'
								className='flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-1 font-medium font-sans text-xs transition-colors data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary lg:h-8 lg:min-h-0 lg:flex-row lg:gap-1.5 lg:px-2 lg:py-0'
							>
								<Power className='size-3.5 shrink-0 text-primary' />
								<span>Servicios</span>
							</TabsTrigger>
						</TabsList>

						<TabsContent value='sandy' className='mt-0'>
							<SandyCoreConfigPanel
								config={sandyConfig}
								onConfigChange={handleSandyConfigChange}
								onApplyProfile={applyCharacterProfile}
								voice={{
									provider: form.tts_provider,
									voiceId: form.voice_id,
									language: form.language,
								}}
							/>
						</TabsContent>

						<TabsContent value='ai' className='mt-0'>
							<AiProviderSection
								connected={connected}
								hideAutonomy={locked}
								form={form}
								geminiState={geminiState}
								localAiState={localAiState}
								localAiMode={localAiMode}
								browserSupportsWebGpu={browserSupportsWebGpu}
								openRouterState={openRouterState}
								setOpenRouterModalOpen={setIsOpenRouterModalOpen}
								updateField={updateField}
								updateLocalAiMode={updateLocalAiMode}
								onProviderChange={handleProviderChange}
								updateChunkSize={updateChunkSize}
								updateChatTriggerMode={updateChatTriggerMode}
								updateChatCommand={updateChatCommand}
								updateConversationMemoryEnabled={updateConversationMemoryEnabled}
							/>
						</TabsContent>

						<TabsContent value='voice' className='mt-0'>
							<VoiceSection
								key={voiceSettingsRevision}
								form={form}
								fishState={fishState}
								updateField={updateField}
								onProviderChange={updateTtsProvider}
							/>
						</TabsContent>

						<TabsContent value='speech' className='mt-0'>
							<SpeechSection
								form={form}
								speechState={speechState}
								browserSupportsNativeSpeech={browserSupportsNativeSpeech}
								isAzureRegionOpen={isAzureRegionOpen}
								setIsAzureRegionOpen={setIsAzureRegionOpen}
								isAzureLanguageOpen={isAzureLanguageOpen}
								setIsAzureLanguageOpen={setIsAzureLanguageOpen}
								updateField={updateField}
								updateSttProvider={updateSttProvider}
								azureRegions={azureRegions}
								azureLanguages={azureLanguages}
							/>
						</TabsContent>

						<TabsContent value='services' className='mt-0'>
							<ServiceLifecycleSection isStopping={isStopping} onStopService={handleStopService} />
						</TabsContent>
					</Tabs>
				</fieldset>
			</section>

			<OpenRouterModelDialog
				open={isOpenRouterModalOpen}
				onOpenChange={setIsOpenRouterModalOpen}
				search={openRouterSearch}
				setSearch={setOpenRouterSearch}
				sort={openRouterSort}
				setSort={handleOpenRouterSortChange}
				isSortOpen={isOpenRouterSortOpen}
				setIsSortOpen={setIsOpenRouterSortOpen}
				loadModels={loadOpenRouterModels}
				isLoading={isLoadingModels}
				error={openRouterModelError}
				models={openRouterModels}
				visibleModels={visibleOpenRouterModels}
				visibleCount={visibleOpenRouterCount}
				onScroll={handleOpenRouterScroll}
				onPickModel={handlePickOpenRouterModel}
			/>
		</div>
	);
}
