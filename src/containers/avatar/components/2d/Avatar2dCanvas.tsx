'use client';
import { FeatureFlagsPanel } from '@/components/FeatureFlags/FeatureFlagsPanel';
import { MicrophoneTile } from '@/components/ServiceControl/MicrophoneTile';
import { ServiceStartCard } from '@/components/ServiceControl/ServiceStartCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar2dCameraPanel } from '@/containers/avatar/components/2d/Avatar2dCameraPanel';
import { Avatar2dExpressionsPanel } from '@/containers/avatar/components/2d/Avatar2dExpressionsPanel';
import { Avatar2dLipSyncPanel } from '@/containers/avatar/components/2d/Avatar2dLipSyncPanel';
import { Avatar2dSettingsPanel } from '@/containers/avatar/components/2d/Avatar2dSettingsPanel';
import { Live2dExpressionsPanel } from '@/containers/avatar/components/2d/Live2dExpressionsPanel';
import { Live2dRenderer } from '@/containers/avatar/components/2d/Live2dRenderer';
import { LivlivExpressionsPanel } from '@/containers/avatar/components/2d/LivlivExpressionsPanel';
import { LivlivRenderer } from '@/containers/avatar/components/2d/LivlivRenderer';
import { LocalAvatarTrackingPanel } from '@/containers/avatar/components/2d/LocalAvatarTrackingPanel';
import { PngTuberRenderer } from '@/containers/avatar/components/2d/PngTuberRenderer';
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
import { SupportWatermark } from '@/containers/avatar/components/common/SupportWatermark';
import { VrmStudioBackgroundPanel } from '@/containers/avatar/components/vrm/VrmStudioBackgroundPanel';
import { useSupportPurchase } from '@/context/SupportPurchaseContext';
import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import {
	DEFAULT_VRM_BACKGROUND_STATE,
	VRM_BACKGROUND_PRESETS,
	type VrmBackgroundState,
	getStoredBackgroundState,
	storeBackgroundState,
} from '@/lib/avatar/vrmBackground';
import { vrmManager } from '@/lib/avatar/vrmManager';
import { avatar2dManager } from '@/lib/avatar2d/avatar2dManager';
import { loadLive2dModel, restoreSavedLive2dModel } from '@/lib/avatar2d/live2dModel';
import type { Avatar2dMode, Avatar2dState } from '@/lib/avatar2d/types';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Upload } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import AvatarFooter from '../AvatarFooter';
interface Props {
	className?: string;
	mode?: Avatar2dMode;
	automaticReactions?: AutomaticReactionSelection;
	externalContent?: ReactNode;
}
const fileToDataUrl = (file: File): Promise<string> => {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = reject;
		reader.readAsDataURL(file);
	});
};
export function Avatar2dCanvas({
	className = '',
	mode,
	automaticReactions,
	externalContent,
}: Props) {
	const supportPurchase = useSupportPurchase();
	const containerRef = useRef<HTMLDivElement | null>(null);
	const modelFileInputRef = useRef<HTMLInputElement | null>(null);
	const [state, setState] = useState<Avatar2dState>(avatar2dManager.getState());
	const [activeTool, setActiveTool] = useState<StudioActiveTool>(null);
	const [isFullscreen, setIsFullscreen] = useState(false);
	const [isHudVisible, setIsHudVisible] = useState(true);
	const [isPlayingAudio, setIsPlayingAudio] = useState(false);
	const [isSpeechActive, setIsSpeechActive] = useState(false);
	const [copied, setCopied] = useState(false);
	const [bgState, setBgState] = useState<VrmBackgroundState>(DEFAULT_VRM_BACKGROUND_STATE);
	const [isDragging, setIsDragging] = useState(false);
	const currentMode = mode ?? state.mode;
	const externalAvatar = Boolean(externalContent);
	const isLivliv = currentMode === 'live2d' && state.live2d.modelFormat === 'livliv';
	useEffect(() => {
		if (mode && mode !== avatar2dManager.getState().mode) {
			avatar2dManager.setMode(mode);
		}
	}, [mode]);
	useEffect(() => {
		const unsubState = avatar2dManager.subscribe((next) => setState(next));
		const storedBg = getStoredBackgroundState();
		setBgState(storedBg);
		const unsubAudio = AudioQueueManager.getInstance().subscribe((playing) => {
			setIsPlayingAudio(playing);
		});
		const unsubSpeech = AudioQueueManager.getInstance().subscribeSpeechState(setIsSpeechActive);
		const handleFullscreenChange = () => {
			setIsFullscreen(Boolean(document.fullscreenElement));
		};
		document.addEventListener('fullscreenchange', handleFullscreenChange);
		return () => {
			unsubState();
			unsubAudio();
			unsubSpeech();
			document.removeEventListener('fullscreenchange', handleFullscreenChange);
		};
	}, []);
	useEffect(() => {
		if (currentMode !== 'live2d' || externalAvatar || state.live2d.modelFormat === 'livliv') return;
		let cancelled = false;
		void restoreSavedLive2dModel().catch((error) => {
			if (!cancelled) console.error('No se pudo restaurar el modelo Live2D:', error);
		});
		return () => {
			cancelled = true;
		};
	}, [currentMode, externalAvatar, state.live2d.modelFormat]);
	useEffect(() => {
		if (currentMode !== 'live2d' || externalAvatar || state.live2d.modelFormat !== 'livliv') return;
		void import('@/lib/avatar2d/livlivModel').then((module) => module.restoreSavedLivlivModel());
	}, [currentMode, externalAvatar, state.live2d.modelFormat]);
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
	const copyOverlayUrl = async () => {
		try {
			if (!supportPurchase) throw new Error('Inicia sesión para vincular tu overlay.');
			const overlayUrl = await supportPurchase.createOverlayUrl('/overlay/avatar2d');
			await navigator.clipboard.writeText(overlayUrl);
			setCopied(true);
			toast.success('Enlace de Overlay 2D para OBS copiado al portapapeles', {
				description: 'Añádelo como Fuente de Navegador (Browser Source) en OBS Studio',
			});
			setTimeout(() => setCopied(false), 2500);
		} catch {
			toast.error('No se pudo copiar el enlace', {
				description: 'Comprueba tu conexión y los permisos del portapapeles e inténtalo de nuevo.',
			});
		}
	};
	const handleBackgroundChange = (next: VrmBackgroundState) => {
		setBgState(next);
		vrmManager.setBackground(next);
		storeBackgroundState(next);
	};
	const handleFileUpload = async (file: File) => {
		const fileName = file.name.toLowerCase();
		// 1. Imagen para fondo o sprite PNGTuber
		if (file.type.startsWith('image/')) {
			try {
				toast.loading('Cargando imagen como fondo del estudio...', { id: 'drop-2d' });
				const dataUrl = await fileToDataUrl(file);
				const nextState: VrmBackgroundState = {
					...bgState,
					mode: 'image',
					imageUrl: dataUrl,
					imageName: file.name,
				};
				handleBackgroundChange(nextState);
				setActiveTool('background');
				toast.success(`Fondo del estudio 2D actualizado con "${file.name}"`, { id: 'drop-2d' });
			} catch {
				toast.error('Error al procesar la imagen de fondo', { id: 'drop-2d' });
			}
			return;
		}
		// 2. Archivo ZIP de modelo Live2D (ej. RetrynowMiku.zip, huohuo2.zip)
		if (fileName.endsWith('.zip')) {
			const toastId = toast.loading(`Desempaquetando modelo Live2D: ${file.name}...`);
			try {
				const loadedPackage = await loadLive2dModel(file);
				if (!loadedPackage) {
					toast.dismiss(toastId);
					return;
				}
				toast.success(`¡Modelo Live2D "${loadedPackage.modelName}" cargado en el navegador!`, {
					id: toastId,
					description: 'Se ha cargado con físicas, seguimiento de cursor y sincronización de voz.',
				});
			} catch (err) {
				const msg = err instanceof Error ? err.message : 'Error al procesar el archivo .ZIP';
				toast.error(msg, {
					id: toastId,
					description:
						'Asegúrate de que el archivo .ZIP contenga un modelo Live2D con archivo .model3.json.',
				});
			}
			return;
		}
		if (fileName.endsWith('.livliv')) {
			const toastId = toast.loading(`Cargando modelo LivLiv: ${file.name}...`);
			try {
				const { stageLivlivFile } = await import('@/lib/avatar2d/livlivModel');
				stageLivlivFile(file);
				avatar2dManager.setLivlivModel(file.name.replace(/\.livliv$/i, ''));
				window.dispatchEvent(new CustomEvent('sandy:livliv-load', { detail: file }));
				toast.dismiss(toastId);
			} catch (err) {
				toast.error(err instanceof Error ? err.message : 'No se pudo guardar el modelo .livliv.', {
					id: toastId,
				});
			}
			return;
		}
		// 3. Archivo .model3.json de Live2D
		if (fileName.endsWith('.model3.json') || fileName.endsWith('.moc3')) {
			toast.info(`Modelo Live2D detectado: "${file.name}"`, {
				description:
					'Para usarlo en VTube Studio, copia toda la carpeta que contiene el archivo .model3.json y sus texturas a la carpeta "Live2DModels" de VTube Studio.',
				duration: 9000,
			});
			return;
		}
		// 4. Archivo VRM (3D)
		if (fileName.endsWith('.vrm')) {
			toast.info(`Detectado avatar 3D: "${file.name}"`, {
				description:
					'Selecciona "Avatar 3D (VRM)" en el selector superior para cargar este modelo en el visor 3D.',
				duration: 7000,
			});
			return;
		}
		// 5. Archivo MMD (.pmx / .pmd)
		if (fileName.endsWith('.pmx') || fileName.endsWith('.pmd')) {
			toast.error(`Modelo MMD 3D detectado: "${file.name}"`, {
				description:
					'Los modelos MMD (.pmx) no son compatibles directamente con VTube Studio 2D. VTube Studio solo admite modelos Live2D (.model3.json).',
				duration: 9000,
			});
			return;
		}
		toast.error(
			'Formato no reconocido. Arrastra una imagen (.png, .jpg), un modelo Live2D descomprimido o .vrm.',
		);
	};
	const handleDrop = (e: React.DragEvent) => {
		e.preventDefault();
		setIsDragging(false);
		const file = e.dataTransfer.files?.[0];
		if (file) {
			void handleFileUpload(file);
		}
	};
	// Capa de fondo configurable idéntica a la del 3D
	const renderBackgroundLayer = () => {
		if (bgState.mode === 'preset' && bgState.presetId === 'checker') {
			return (
				<div className='pointer-events-none absolute inset-0 bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] bg-[size:24px_24px] opacity-70' />
			);
		}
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
							transform: bgState.imageBlur > 0 ? 'scale(1.04)' : undefined,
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
			className={`relative flex w-full flex-col gap-0 overflow-hidden bg-card p-0 shadow-none ${
				isFullscreen
					? 'fixed inset-0 z-50 h-screen w-screen rounded-none border-0'
					: 'min-h-0 flex-1 rounded-2xl border border-border/80 transition-shadow duration-300'
			} ${className}`}
			onDragOver={(e) => {
				if (externalAvatar) return;
				e.preventDefault();
				setIsDragging(true);
			}}
			onDragLeave={(e) => {
				if (!containerRef.current?.contains(e.relatedTarget as Node)) {
					setIsDragging(false);
				}
			}}
			onDrop={externalAvatar ? undefined : handleDrop}
		>
			{/* Encabezado HUD superior del Estudio 2D (Flotante en fullscreen para no redimensionar el canvas) */}
			{isHudVisible && !externalAvatar && (
				<div className='pointer-events-none absolute top-2 right-3 left-3 z-20 flex min-h-8 items-center justify-between gap-3 md:right-20'>
					<div className='flex min-w-0 items-center gap-2 rounded-md bg-background/85 px-2 py-1'>
						<span className='truncate font-medium text-foreground text-xs'>
							{currentMode === 'pngtuber'
								? 'PNGTuber'
								: state.live2d.modelFormat === 'livliv'
									? 'LivLiv'
									: 'Live2D'}
						</span>
						{isPlayingAudio && <span className='text-secondary text-xs'>Voz activa</span>}
					</div>
					<div className='pointer-events-auto flex gap-1'>
						<input
							ref={modelFileInputRef}
							type='file'
							accept='.zip,.livliv'
							className='hidden'
							onChange={(event) => {
								const file = event.target.files?.[0];
								if (file) void handleFileUpload(file);
								event.target.value = '';
							}}
						/>
						{currentMode === 'live2d' && (
							<Button
								variant='ghost'
								size='sm'
								onClick={() => modelFileInputRef.current?.click()}
								className='h-8 shrink-0 gap-1.5 bg-background/85 px-2 text-xs'
							>
								<Upload className='size-3.5' />
								<span>Cargar modelo</span>
							</Button>
						)}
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
			{/* Escenario 2D interactivo con Dock y Paneles */}
			<CardContent
				className={`relative flex flex-col p-0 ${
					isFullscreen ? 'absolute inset-0 h-full w-full' : 'min-h-0 flex-1'
				}`}
			>
				<div
					className={`@container relative w-full min-w-0 overflow-hidden ${
						isFullscreen ? 'h-full flex-1' : 'h-full min-h-0 flex-1'
					}`}
				>
					{/* Capa de fondo */}
					{!externalAvatar && renderBackgroundLayer()}
					{!externalAvatar && <SpeechCaptionsLayer editable />}
					{/* Renderizador activo: PNGTuber o Live2D */}
					{externalAvatar ? (
						<div className='h-full overflow-y-auto overscroll-contain p-3 pb-24 md:pr-24 md:pb-3'>
							{externalContent}
						</div>
					) : currentMode === 'pngtuber' ? (
						<PngTuberRenderer
							config={state.pngtuber}
							onTransformChange={(transform) => avatar2dManager.setTransform(transform, 'pngtuber')}
						/>
					) : state.live2d.modelFormat === 'livliv' ? (
						<LivlivRenderer
							config={state.live2d}
							onTransformChange={(transform) => avatar2dManager.setTransform(transform, 'live2d')}
						/>
					) : (
						<Live2dRenderer
							config={state.live2d}
							onTransformChange={(transform) => avatar2dManager.setTransform(transform, 'live2d')}
						/>
					)}
					{/* Dock Lateral Vertical Unificado (Lado derecho homologado) */}
					{!externalAvatar && <SupportWatermark dockVisible={isHudVisible} />}
					{currentMode === 'live2d' && !externalAvatar && (
						<LocalAvatarTrackingPanel
							open={activeTool === 'tracking' && isHudVisible}
							onClose={() => setActiveTool(null)}
						/>
					)}
					<StudioDock
						serviceControlsOnly={externalAvatar}
						showManualExpressions
						mode={currentMode}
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
						{activeTool &&
							isHudVisible &&
							(!externalAvatar || ['microphone', 'services', 'features'].includes(activeTool)) && (
								<>
									{activeTool === 'automaticReactions' && automaticReactions && (
										<motion.div
											initial={{ opacity: 0, scale: 0.96, x: 20 }}
											animate={{ opacity: 1, scale: 1, x: 0 }}
											exit={{ opacity: 0, scale: 0.96, x: 20 }}
											transition={{ duration: 0.2, ease: 'easeOut' }}
											className='pointer-events-auto absolute right-3 bottom-20 left-3 z-30 max-h-[calc(100%-6rem)] overflow-y-auto [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] md:top-4 md:right-20 md:bottom-auto md:left-auto md:max-h-[calc(100%-2rem)] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar]:size-1'
										>
											<AutomaticReactionsCard
												{...automaticReactions}
												onClose={() => setActiveTool(null)}
											/>
										</motion.div>
									)}
									{(activeTool === 'emotions' || activeTool === 'expressions') &&
										(isLivliv ? (
											<LivlivExpressionsPanel onClose={() => setActiveTool(null)} />
										) : currentMode === 'live2d' ? (
											<Live2dExpressionsPanel
												onClose={() => setActiveTool(null)}
												onOpenModelSelect={() => setActiveTool('model')}
											/>
										) : (
											<Avatar2dExpressionsPanel onClose={() => setActiveTool(null)} />
										))}
									{activeTool === 'lipsync' && (
										<Avatar2dLipSyncPanel onClose={() => setActiveTool(null)} />
									)}
									{activeTool === 'background' && (
										<motion.div
											initial={{ opacity: 0, scale: 0.96, x: 20 }}
											animate={{ opacity: 1, scale: 1, x: 0 }}
											exit={{ opacity: 0, scale: 0.96, x: 20 }}
											transition={{ duration: 0.2, ease: 'easeOut' }}
											className='pointer-events-auto absolute right-3 bottom-20 left-3 z-30 max-h-[calc(100%-6rem)] overflow-y-auto md:top-4 md:right-20 md:bottom-auto md:left-auto md:max-h-[calc(100%-2rem)]'
										>
											<VrmStudioBackgroundPanel
												state={bgState}
												onChange={handleBackgroundChange}
												onClose={() => setActiveTool(null)}
											/>
										</motion.div>
									)}
									{activeTool === 'camera' && (
										<Avatar2dCameraPanel
											mode={currentMode}
											containerHeight={containerRef.current?.clientHeight || 600}
											onClose={() => setActiveTool(null)}
										/>
									)}
									{activeTool === 'settings' && (
										<Avatar2dSettingsPanel mode={currentMode} onClose={() => setActiveTool(null)} />
									)}
									{(activeTool === 'microphone' ||
										activeTool === 'services' ||
										activeTool === 'features') && (
										<motion.div
											initial={{ opacity: 0, scale: 0.96, x: 20 }}
											animate={{ opacity: 1, scale: 1, x: 0 }}
											exit={{ opacity: 0, scale: 0.96, x: 20 }}
											transition={{ duration: 0.2, ease: 'easeOut' }}
											className='pointer-events-auto absolute right-3 bottom-20 left-3 z-30 max-h-[calc(100%-6rem)] overflow-y-auto md:top-4 md:right-20 md:bottom-auto md:left-auto md:max-h-[calc(100%-2rem)] md:w-[420px]'
										>
											{activeTool === 'microphone' ? (
												<MicrophoneTile />
											) : activeTool === 'services' ? (
												<ServiceStartCard />
											) : (
												<FeatureFlagsPanel onClose={() => setActiveTool(null)} />
											)}
										</motion.div>
									)}
								</>
							)}
					</AnimatePresence>
					{/* Zona de Drop visual mientras se arrastra un archivo */}
					<AnimatePresence>
						{isDragging && (
							<motion.div
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								className='pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 border-2 border-primary border-dashed bg-background/90 p-6 text-center backdrop-blur-md'
							>
								<div className='flex size-16 animate-bounce items-center justify-center rounded-2xl bg-primary/15 text-primary shadow-lg'>
									<Upload className='size-8' />
								</div>
								<div className='max-w-md space-y-1'>
									<p className='font-display font-semibold text-base text-foreground'>
										Suelta tu archivo aquí
									</p>
									<p className='text-muted-foreground text-xs leading-relaxed'>
										Imágenes (.png, .jpg) para fondos o sprites, o paquetes de modelos
									</p>
								</div>
							</motion.div>
						)}
					</AnimatePresence>
				</div>
				{!externalAvatar && (
					<AvatarFooter isHudVisible={isHudVisible} isFullscreen={isFullscreen} />
				)}
			</CardContent>
		</Card>
	);
}
