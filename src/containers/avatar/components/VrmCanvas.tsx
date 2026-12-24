'use client';
import { getSettings, saveSettings } from '@/api/settings';
import { FeatureFlagsPanel } from '@/components/FeatureFlags/FeatureFlagsPanel';
import { MicrophoneTile } from '@/components/ServiceControl/MicrophoneTile';
import { ServiceStartCard } from '@/components/ServiceControl/ServiceStartCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LocalAvatarTrackingPanel } from '@/containers/avatar/components/2d/LocalAvatarTrackingPanel';
import {
	type AutomaticReactionSelection,
	AutomaticReactionsCard,
} from '@/containers/avatar/components/AutomaticReactionsCard';
import {
	CaptionsOverlayButton,
	SpeechCaptionsLayer,
} from '@/containers/avatar/components/common/CaptionsOverlayButton';
import {
	type StudioActiveTool,
	StudioDock,
} from '@/containers/avatar/components/common/StudioDock';
import { VrmStudioBackgroundPanel } from '@/containers/avatar/components/vrm/VrmStudioBackgroundPanel';
import { VrmStudioCameraPanel } from '@/containers/avatar/components/vrm/VrmStudioCameraPanel';
import { VrmStudioExpressionsPanel } from '@/containers/avatar/components/vrm/VrmStudioExpressionsPanel';
import { VrmStudioIdlePanel } from '@/containers/avatar/components/vrm/VrmStudioIdlePanel';
import { VrmStudioLipSyncPanel } from '@/containers/avatar/components/vrm/VrmStudioLipSyncPanel';
import { VrmStudioModelPanel } from '@/containers/avatar/components/vrm/VrmStudioModelPanel';
import { VrmStudioTriggersPanel } from '@/containers/avatar/components/vrm/VrmStudioTriggersPanel';
import { useSupportPurchase } from '@/context/SupportPurchaseContext';
import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import {
	DEFAULT_VRM_BACKGROUND_STATE,
	VRM_BACKGROUND_PRESETS,
	type VrmBackgroundState,
	fileToDataUrl,
	getStoredBackgroundState,
	storeBackgroundState,
} from '@/lib/avatar/vrmBackground';
import { vrmManager } from '@/lib/avatar/vrmManager';
import type { VrmSceneCameraState } from '@/lib/avatar/vrmScenes';
import {
	type VrmTriggerRule,
	claimLegacyVrmTriggerRules,
	clearLegacyVrmTriggerRules,
	getLegacyVrmTriggerRules,
	hasMigratedVrmTriggerRules,
	markVrmTriggerRulesMigrated,
	releaseLegacyVrmTriggerRules,
	setVrmTriggerRules,
} from '@/lib/avatar/vrmTriggerGraph';
import { type VrmCameraPreset, VrmViewer } from '@/lib/avatar/vrmViewer';
import { useAuth } from '@clerk/nextjs';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, RefreshCw, Upload, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import AvatarFooter from './AvatarFooter';
import { SupportWatermark } from './common/SupportWatermark';
interface Props {
	className?: string;
	onEmotionSelect?: (emotion: string) => void;
	automaticReactions?: AutomaticReactionSelection;
}
export function VrmCanvas({ className = '', automaticReactions }: Props) {
	const supportPurchase = useSupportPurchase();
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const containerRef = useRef<HTMLDivElement | null>(null);
	const viewportRef = useRef<HTMLDivElement | null>(null);
	const viewerRef = useRef<VrmViewer | null>(null);
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	const [fps, setFps] = useState<number>(60);
	const [modelMeta, setModelMeta] = useState(vrmManager.getMeta());
	const [isDragging, setIsDragging] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [cameraPreset, setCameraPreset] = useState<VrmCameraPreset>('face');
	const [copied, setCopied] = useState(false);
	// Estado de la suite VTube Studio / VNyan
	const [activeTool, setActiveTool] = useState<StudioActiveTool>(null);
	const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
	const [isHudVisible, setIsHudVisible] = useState<boolean>(true);
	const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
	const [isSpeechActive, setIsSpeechActive] = useState(false);
	const { getToken, isLoaded: isAuthLoaded, isSignedIn, userId } = useAuth();
	const [triggerRules, setTriggerRules] = useState<VrmTriggerRule[]>([]);
	const [legacyRulesAvailable, setLegacyRulesAvailable] = useState(false);
	const [triggerRulesStatus, setTriggerRulesStatus] = useState<'loading' | 'ready' | 'error'>(
		'loading',
	);
	const [triggerRulesSaveStatus, setTriggerRulesSaveStatus] = useState<
		'idle' | 'saving' | 'saved' | 'error'
	>('idle');
	const [triggerRulesReload, setTriggerRulesReload] = useState(0);
	const triggerRulesDirty = useRef(false);
	const legacyImportOwner = useRef<string | null>(null);
	const currentUserId = useRef(userId);
	currentUserId.current = userId;
	// Estado avanzado del Fondo (Color sólido, Presets, Imagen propia)
	const [bgState, setBgState] = useState<VrmBackgroundState>(DEFAULT_VRM_BACKGROUND_STATE);
	useEffect(() => {
		let cancelled = false;
		if (legacyImportOwner.current && legacyImportOwner.current !== userId) {
			releaseLegacyVrmTriggerRules(legacyImportOwner.current);
			legacyImportOwner.current = null;
		}
		setTriggerRulesStatus('loading');
		setVrmTriggerRules([]);
		setTriggerRules([]);
		setLegacyRulesAvailable(false);
		triggerRulesDirty.current = false;
		setTriggerRulesSaveStatus('idle');
		if (!isAuthLoaded) return;
		if (!isSignedIn || !userId) {
			setTriggerRulesStatus('ready');
			return;
		}
		void (async () => {
			try {
				const token = await getToken();
				const response = await getSettings({ token });
				if (cancelled) return;
				let accountRules = response.settings?.vrm_trigger_rules;
				const legacyRules = getLegacyVrmTriggerRules();
				const canOfferLegacyImport = legacyRules.length > 0 && !hasMigratedVrmTriggerRules();
				setLegacyRulesAvailable(canOfferLegacyImport);
				if (!Array.isArray(accountRules)) {
					accountRules = [];
					if (!canOfferLegacyImport) {
						await saveSettings({ vrm_trigger_rules: accountRules }, { token });
					}
				}
				if (cancelled) return;
				setVrmTriggerRules(accountRules);
				setTriggerRules(accountRules);
				setTriggerRulesStatus('ready');
			} catch (error) {
				if (cancelled) return;
				console.error('No se pudieron cargar las reglas del avatar:', error);
				setTriggerRulesStatus('error');
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [getToken, isAuthLoaded, isSignedIn, triggerRulesReload, userId]);
	useEffect(() => {
		if (!triggerRulesDirty.current || triggerRulesStatus !== 'ready' || !userId) return;
		const accountId = userId;
		const timeoutId = window.setTimeout(() => {
			void (async () => {
				if (currentUserId.current !== accountId) return;
				triggerRulesDirty.current = false;
				const claimedMigration = legacyImportOwner.current === accountId;
				setTriggerRulesSaveStatus('saving');
				try {
					const token = await getToken();
					if (currentUserId.current !== accountId) return;
					await saveSettings({ vrm_trigger_rules: triggerRules }, { token });
					if (claimedMigration) {
						markVrmTriggerRulesMigrated();
						clearLegacyVrmTriggerRules();
						legacyImportOwner.current = null;
						if (currentUserId.current === accountId) setLegacyRulesAvailable(false);
					}
					if (currentUserId.current === accountId) setTriggerRulesSaveStatus('saved');
				} catch (error) {
					console.error('No se pudieron guardar las reglas del avatar:', error);
					if (claimedMigration) {
						releaseLegacyVrmTriggerRules(accountId);
						if (legacyImportOwner.current === accountId) legacyImportOwner.current = null;
					}
					if (currentUserId.current === accountId) setTriggerRulesSaveStatus('error');
				}
			})();
		}, 450);
		return () => window.clearTimeout(timeoutId);
	}, [getToken, triggerRules, triggerRulesStatus, userId]);
	const handleTriggerRulesChange = (nextRules: VrmTriggerRule[]) => {
		triggerRulesDirty.current = true;
		setVrmTriggerRules(nextRules);
		setTriggerRules(nextRules);
		setTriggerRulesSaveStatus('saving');
	};
	const retryTriggerRulesSave = () => {
		triggerRulesDirty.current = true;
		setTriggerRulesSaveStatus('saving');
		setTriggerRules((rules) => [...rules]);
	};
	const importLegacyTriggerRules = () => {
		if (!userId) return;
		if (legacyImportOwner.current) return;
		const legacyRules = getLegacyVrmTriggerRules();
		if (!legacyRules.length) {
			setLegacyRulesAvailable(false);
			return;
		}
		if (!claimLegacyVrmTriggerRules(userId)) {
			toast.error('Estas reglas ya están en proceso de importación a otra cuenta.');
			return;
		}
		legacyImportOwner.current = userId;
		const existingIds = new Set(triggerRules.map((rule) => rule.id));
		const rulesToImport = legacyRules.filter((rule) => !existingIds.has(rule.id));
		if (!rulesToImport.length) {
			markVrmTriggerRulesMigrated();
			clearLegacyVrmTriggerRules();
			legacyImportOwner.current = null;
			setLegacyRulesAvailable(false);
			return;
		}
		handleTriggerRulesChange([...triggerRules, ...rulesToImport]);
	};
	// Cargar configuración guardada del fondo al montar y sincronizar con vrmManager
	useEffect(() => {
		const stored = getStoredBackgroundState();
		setBgState(stored);
		vrmManager.setBackground(stored);
		const unregisterBg = vrmManager.subscribeBackground((next) => {
			setBgState(next);
		});
		return () => unregisterBg();
	}, []);
	// Suscribirse al reproductor de audio global
	useEffect(() => {
		const manager = AudioQueueManager.getInstance();
		const unsubscribe = manager.subscribe((playing) => {
			setIsPlayingAudio(playing);
		});
		const unsubscribeSpeech = manager.subscribeSpeechState(setIsSpeechActive);
		return () => {
			unsubscribe();
			unsubscribeSpeech();
		};
	}, []);
	// Montar y gestionar el renderizador WebGL
	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const viewer = new VrmViewer({
			canvas,
			transparent: true,
		});
		viewerRef.current = viewer;
		const unregisterFps = viewer.onFpsUpdate((val) => setFps(val));
		const unregisterViewer = vrmManager.registerViewer(viewer);
		const unregisterCamera = viewer.onCameraChange((transform) => {
			vrmManager.setCameraTransform(transform);
		});
		const unsubscribeMeta = vrmManager.subscribe(() => {
			setModelMeta(vrmManager.getMeta());
		});
		return () => {
			unregisterFps();
			unregisterViewer();
			unregisterCamera();
			unsubscribeMeta();
			viewer.dispose();
			viewerRef.current = null;
		};
	}, []);
	// Observador de dimensiones exactas del viewport (elimina cualquier estiramiento en fullscreen o al ocultar HUD)
	useEffect(() => {
		const viewport = viewportRef.current;
		if (!viewport) return;
		const handleResize = (width: number, height: number) => {
			if (width > 0 && height > 0 && viewerRef.current) {
				viewerRef.current.resize(width, height);
			}
		};
		const ro = new ResizeObserver((entries) => {
			for (const entry of entries) {
				const { width, height } = entry.contentRect;
				handleResize(width, height);
			}
		});
		ro.observe(viewport);
		handleResize(viewport.clientWidth, viewport.clientHeight);
		return () => ro.disconnect();
	}, []);
	// Escuchar cambios de pantalla completa del navegador (incluyendo tecla Escape)
	useEffect(() => {
		const handleFullscreenChange = () => {
			const isFs = Boolean(document.fullscreenElement);
			setIsFullscreen(isFs);
			setTimeout(() => {
				const viewport = viewportRef.current;
				if (viewport && viewerRef.current) {
					viewerRef.current.resize(viewport.clientWidth, viewport.clientHeight);
				}
			}, 50);
		};
		document.addEventListener('fullscreenchange', handleFullscreenChange);
		return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
	}, []);
	const handleToggleFullscreen = async () => {
		try {
			const target = containerRef.current;
			if (!target) return;
			if (!document.fullscreenElement) {
				if (target.requestFullscreen) {
					await target.requestFullscreen();
				}
			} else if (document.exitFullscreen) {
				await document.exitFullscreen();
			}
		} catch {
			toast.error('No se pudo alternar pantalla completa');
		}
	};
	const handleBackgroundChange = (next: VrmBackgroundState) => {
		setBgState(next);
		storeBackgroundState(next);
		vrmManager.setBackground(next);
	};
	const handleFileUpload = async (file: File) => {
		// Detección inteligente: archivo .vrm o imagen de fondo
		if (file.name.toLowerCase().endsWith('.vrm')) {
			setIsLoading(true);
			const toastId = toast.loading(`Cargando modelo VRM: ${file.name}...`);
			try {
				await vrmManager.loadModelFile(file);
				toast.success(`Avatar "${file.name}" cargado con éxito`, { id: toastId });
			} catch (err) {
				const msg = err instanceof Error ? err.message : 'Error al cargar el avatar VRM';
				toast.error(msg, { id: toastId });
			} finally {
				setIsLoading(false);
			}
			return;
		}
		if (file.type.startsWith('image/')) {
			try {
				toast.loading('Cargando imagen como fondo del estudio...', { id: 'drop-bg' });
				const dataUrl = await fileToDataUrl(file);
				const nextState: VrmBackgroundState = {
					...bgState,
					mode: 'image',
					imageUrl: dataUrl,
					imageName: file.name,
				};
				handleBackgroundChange(nextState);
				setActiveTool('background');
				toast.success(`Fondo actualizado con "${file.name}"`, { id: 'drop-bg' });
			} catch {
				toast.error('Error al procesar la imagen de fondo', { id: 'drop-bg' });
			}
			return;
		}
		toast.error('Formato no compatible. Arrastra un modelo .vrm o una imagen .png/.jpg');
	};
	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		setIsDragging(false);
		const file = e.dataTransfer.files?.[0];
		if (file) {
			void handleFileUpload(file);
		}
	};
	const handleCameraChange = (preset: VrmCameraPreset) => {
		setCameraPreset(preset);
		vrmManager.setCameraPreset(preset);
	};
	const handleSceneCameraApply = (camera: VrmSceneCameraState) => {
		setCameraPreset(camera.preset);
		if (camera.transform) vrmManager.setCameraTransform(camera.transform);
		else vrmManager.setCameraPreset(camera.preset);
	};
	const copyOverlayUrl = async () => {
		if (typeof window === 'undefined') return;
		try {
			if (!supportPurchase) throw new Error('Inicia sesión para vincular tu overlay.');
			const url = await supportPurchase.createOverlayUrl('/overlay/avatar');
			await navigator.clipboard.writeText(url);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
			toast.success('Enlace de OBS copiado. Mantén privado el enlace vinculado a tu cuenta.');
		} catch {
			toast.error(
				'No se pudo preparar el enlace. Comprueba tu conexión y los permisos del portapapeles.',
			);
		}
	};
	// Generar estilos visuales del fondo
	const renderBackgroundLayer = () => {
		if (bgState.mode === 'color') {
			return (
				<div
					className='absolute inset-0 transition-colors duration-300'
					style={{ backgroundColor: bgState.customColor }}
				/>
			);
		}
		if (bgState.mode === 'image' && bgState.imageUrl) {
			return (
				<>
					<div
						className='absolute inset-0 transition-all duration-300'
						style={{
							backgroundImage: `url("${bgState.imageUrl}")`,
							backgroundSize: bgState.imageFit,
							backgroundPosition: 'center',
							backgroundRepeat: 'no-repeat',
							filter: bgState.imageBlur > 0 ? `blur(${bgState.imageBlur}px)` : undefined,
							transform: bgState.imageBlur > 0 ? 'scale(1.04)' : undefined, // evita bordes blancos al desenfocar
						}}
					/>
					{bgState.imageDim > 0 && (
						<div
							className='pointer-events-none absolute inset-0 bg-black transition-opacity'
							style={{ opacity: bgState.imageDim }}
						/>
					)}
				</>
			);
		}
		// Presets
		const match =
			VRM_BACKGROUND_PRESETS.find((p) => p.id === bgState.presetId) || VRM_BACKGROUND_PRESETS[0];
		if (match.backgroundColor) {
			return (
				<div
					className='absolute inset-0 transition-colors duration-300'
					style={{ backgroundColor: match.backgroundColor }}
				/>
			);
		}
		return <div className={`absolute inset-0 transition-all duration-300 ${match.styleClass}`} />;
	};
	return (
		<Card
			ref={containerRef}
			className={`relative flex min-h-0 w-full flex-1 flex-col gap-0 overflow-hidden bg-card p-0 shadow-none ${
				isFullscreen
					? 'fixed inset-0 z-50 h-screen w-screen rounded-none border-0'
					: 'rounded-2xl border border-border/80 transition-shadow duration-300'
			} ${className}`}
			onDragOver={(e) => {
				e.preventDefault();
				setIsDragging(true);
			}}
			onDragLeave={() => setIsDragging(false)}
			onDrop={handleDrop}
		>
			{/* Encabezado HUD superior (Flotante en fullscreen para no redimensionar el canvas) */}
			{isHudVisible && (
				<div className='pointer-events-none absolute top-2 right-3 left-3 z-20 flex min-h-8 items-center justify-between gap-3 md:right-20'>
					<div className='flex min-w-0 items-center gap-2 rounded-md bg-background/85 px-2 py-1'>
						<span className='truncate font-medium text-foreground text-xs'>
							{modelMeta?.name ?? 'Carga un avatar VRM'}
						</span>
						<span className='font-mono text-[10px] text-muted-foreground tabular-nums'>
							{fps} FPS
						</span>
						{isPlayingAudio && <span className='text-secondary text-xs'>Voz activa</span>}
					</div>
					<div className='pointer-events-auto flex shrink-0 items-center gap-1'>
						<Button
							variant='ghost'
							size='sm'
							disabled={isLoading}
							onClick={() => fileInputRef.current?.click()}
							className='h-8 shrink-0 gap-1.5 bg-background/85 px-2 text-xs'
						>
							<Upload className={`size-3.5 ${isLoading ? 'animate-pulse' : ''}`} />
							<span>{isLoading ? 'Cargando…' : 'Cargar modelo'}</span>
						</Button>
						<Button
							variant='ghost'
							size='sm'
							onClick={copyOverlayUrl}
							className='h-8 shrink-0 gap-1.5 bg-background/85 px-2 text-xs'
							aria-label='Copiar enlace del overlay para OBS'
						>
							{copied ? <Check className='size-3.5' /> : <Copy className='size-3.5' />}
							<span>Overlay OBS</span>
						</Button>
						<CaptionsOverlayButton />
					</div>
				</div>
			)}
			{/* Escenario 3D Interactivo con Dock y Paneles Flotantes (VTube Studio / VNyan Style) */}
			<CardContent
				className={`relative flex min-h-0 flex-1 flex-col p-0 ${
					isFullscreen ? 'absolute inset-0 h-full w-full' : ''
				}`}
			>
				<div
					ref={viewportRef}
					className={`@container relative w-full min-w-0 overflow-hidden ${
						isFullscreen ? 'h-full flex-1' : 'h-full min-h-0 flex-1'
					}`}
				>
					{/* Capa de Fondo (Presets / Color / Imagen) */}
					{renderBackgroundLayer()}
					{/* Canvas WebGL Three.js a 60 FPS */}
					<canvas
						ref={canvasRef}
						className='relative z-10 block h-full w-full cursor-grab active:cursor-grabbing'
					/>
					<SpeechCaptionsLayer editable />
					{/* Dock Lateral Vertical (Estilo VTube Studio / VNyan) */}
					<SupportWatermark dockVisible={isHudVisible} />
					<LocalAvatarTrackingPanel
						open={activeTool === 'tracking' && isHudVisible}
						target='vrm'
						onClose={() => setActiveTool(null)}
					/>
					<StudioDock
						mode='vrm'
						activeTool={activeTool}
						onToggleTool={(tool) => setActiveTool(tool)}
						isPlayingAudio={isPlayingAudio}
						isSpeechActive={isSpeechActive}
						onStopSpeech={() => AudioQueueManager.getInstance().clearQueue()}
						isFullscreen={isFullscreen}
						onToggleFullscreen={handleToggleFullscreen}
						isHudVisible={isHudVisible}
						onToggleHud={() => setIsHudVisible(!isHudVisible)}
						hasCustomBackground={bgState.mode !== 'preset' || bgState.presetId !== 'studio'}
					/>
					{/* Paneles Flotantes Modulares dentro del Escenario */}
					<AnimatePresence>
						{activeTool && isHudVisible && (
							<motion.div
								initial={{ opacity: 0, x: 20, scale: 0.96 }}
								animate={{ opacity: 1, x: 0, scale: 1 }}
								exit={{ opacity: 0, x: 20, scale: 0.96 }}
								transition={{ duration: 0.2, ease: 'easeOut' }}
								className='absolute right-3 bottom-20 left-3 z-30 max-h-[calc(100%-6rem)] overflow-y-auto [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] md:top-4 md:right-20 md:bottom-auto md:left-auto md:max-h-[calc(100%-2rem)] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar]:size-1'
							>
								{activeTool === 'automaticReactions' && automaticReactions && (
									<AutomaticReactionsCard
										{...automaticReactions}
										onClose={() => setActiveTool(null)}
									/>
								)}
								{activeTool === 'expressions' && (
									<VrmStudioExpressionsPanel onClose={() => setActiveTool(null)} />
								)}
								{activeTool === 'idle' && (
									<VrmStudioIdlePanel onClose={() => setActiveTool(null)} />
								)}
								{activeTool === 'lipsync' && (
									<VrmStudioLipSyncPanel onClose={() => setActiveTool(null)} />
								)}
								{activeTool === 'background' && (
									<VrmStudioBackgroundPanel
										state={bgState}
										onChange={handleBackgroundChange}
										onClose={() => setActiveTool(null)}
										getCameraState={() => vrmManager.getCameraState()}
										onApplyCamera={handleSceneCameraApply}
									/>
								)}
								{activeTool === 'camera' && (
									<VrmStudioCameraPanel
										currentPreset={cameraPreset}
										onSelectPreset={handleCameraChange}
										onClose={() => setActiveTool(null)}
									/>
								)}
								{activeTool === 'model' && (
									<VrmStudioModelPanel
										modelMeta={modelMeta}
										onUploadClick={() => fileInputRef.current?.click()}
										onClose={() => setActiveTool(null)}
									/>
								)}
								{activeTool === 'triggers' && (
									<VrmStudioTriggersPanel
										error={triggerRulesStatus === 'error'}
										loading={triggerRulesStatus === 'loading'}
										onChange={handleTriggerRulesChange}
										onClose={() => setActiveTool(null)}
										onImportLegacy={importLegacyTriggerRules}
										onRetry={() => setTriggerRulesReload((value) => value + 1)}
										onRetrySave={retryTriggerRulesSave}
										legacyRulesAvailable={legacyRulesAvailable}
										rules={triggerRules}
										saveStatus={triggerRulesSaveStatus}
									/>
								)}
								{activeTool === 'microphone' && (
									<div className='w-full min-w-0 md:w-[340px]'>
										<MicrophoneTile />
									</div>
								)}
								{activeTool === 'services' && (
									<div className='w-full min-w-0 md:w-[340px]'>
										<ServiceStartCard />
									</div>
								)}
								{activeTool === 'features' && (
									<div className='w-full min-w-0 md:w-[420px]'>
										<FeatureFlagsPanel onClose={() => setActiveTool(null)} />
									</div>
								)}
							</motion.div>
						)}
					</AnimatePresence>
					{/* Zona de Drop / Carga cuando no hay modelo o mientras se arrastra */}
					{(!modelMeta || isDragging) && (
						<button
							type='button'
							onClick={() => fileInputRef.current?.click()}
							className={`absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center gap-4 p-6 text-center transition-all ${
								isDragging
									? 'border-2 border-secondary border-dashed bg-secondary/20 backdrop-blur-md'
									: 'bg-background/85 backdrop-blur-md hover:bg-background/80'
							}`}
						>
							<div className='rounded-3xl border border-secondary/30 bg-secondary/10 p-5 text-secondary shadow-lg'>
								<Upload className='size-10 animate-bounce' />
							</div>
							<div className='max-w-md space-y-1.5'>
								<p className='font-display font-semibold text-base text-foreground'>
									{isDragging
										? 'Suelta tu archivo .VRM o imagen aquí'
										: 'Carga tu avatar 3D (.vrm)'}
								</p>
								<p className='text-muted-foreground text-xs leading-relaxed'>
									Arrastra tu modelo .vrm o haz clic para seleccionarlo. También puedes arrastrar
									imágenes para usarlas de fondo.
								</p>
							</div>
							<span
								className={`inline-flex h-9 items-center gap-2 rounded-xl bg-secondary px-4 font-medium text-secondary-foreground text-xs shadow-md transition-transform hover:scale-[1.02] ${
									isLoading ? 'pointer-events-none opacity-60' : ''
								}`}
							>
								{isLoading ? (
									<>
										<RefreshCw className='size-4 animate-spin' /> Cargando modelo...
									</>
								) : (
									<>
										<User className='size-4' /> Seleccionar archivo .vrm
									</>
								)}
							</span>
						</button>
					)}
					<input
						ref={fileInputRef}
						type='file'
						accept='.vrm,image/*'
						className='hidden'
						onChange={(e) => {
							const file = e.target.files?.[0];
							if (file) void handleFileUpload(file);
							e.currentTarget.value = '';
						}}
					/>
				</div>
			</CardContent>
			<AvatarFooter isHudVisible={isHudVisible} isFullscreen={isFullscreen} />
		</Card>
	);
}
export default VrmCanvas;
