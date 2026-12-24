'use client';

import { start, stop } from '@/api/sandycore';
import { ServiceStartSkeleton } from '@/components/loading/dashboard-skeletons';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useStatus } from '@/context/StatusContext';
import { useServiceStatus } from '@/hooks/useServiceStatus';
import { getAiErrorCode, getAiErrorMessage } from '@/lib/ai-errors';
import { getStoredAiProvider } from '@/lib/ai-provider';
import { getStoredLocalAiMode, isBrowserWebGpuAvailable } from '@/lib/local-ai-config';
import { prepareLocalBrowserAi } from '@/lib/localBrowserAi';
import { getStoredLocalBrowserModel } from '@/lib/localBrowserModels';
import { trackVtuberStart } from '@/lib/posthog-activation';
import { markServiceStarted, stopServiceRuntime } from '@/lib/serviceRuntime';
import { cn } from '@/lib/utils';
import { AlertTriangle, Download, LoaderCircle, Pause, Play, Power } from 'lucide-react';
import { useRouter } from 'next/navigation';
import posthog from 'posthog-js';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ThinkingOrb } from 'thinking-orbs';
export function ServiceStartCard() {
	const router = useRouter();
	const { setStatus } = useStatus();
	const { settings } = useAppSettings();
	const [isBusy, setIsBusy] = useState(false);
	const [isPreparingLocalAi, setIsPreparingLocalAi] = useState(false);
	const [localAiStartupStatus, setLocalAiStartupStatus] = useState('');
	const [isStopConfirmOpen, setIsStopConfirmOpen] = useState(false);
	const startAttemptInFlight = useRef(false);
	const {
		serviceStatus,
		isRunning,
		hasLoaded: hasLoadedStatus,
		hasError: statusError,
		refresh: refreshStatus,
	} = useServiceStatus();

	const statusLoaded = hasLoadedStatus;

	const isConfigured = serviceStatus?.platforms
		? Boolean(
				serviceStatus.platforms.twitch?.connected ||
					serviceStatus.platforms.kick?.connected ||
					serviceStatus.platforms.youtube?.connected ||
					serviceStatus.platforms.tiktok?.connected,
			)
		: hasLoadedStatus
			? false
			: null;

	const handleStart = async () => {
		if (startAttemptInFlight.current) return;
		startAttemptInFlight.current = true;
		try {
			setIsBusy(true);
			const aiProvider = getStoredAiProvider() ?? settings?.ai_provider ?? 'gemini';
			if (aiProvider === 'local' && getStoredLocalAiMode() === 'webgpu') {
				if (!isBrowserWebGpuAvailable()) {
					toast.error(
						'No se pueden iniciar los servicios: WebGPU no está disponible en este navegador.',
					);
					return;
				}

				setIsPreparingLocalAi(true);
				setLocalAiStartupStatus('Preparando el modelo local…');
				try {
					const runtime = await prepareLocalBrowserAi(
						setLocalAiStartupStatus,
						getStoredLocalBrowserModel(),
					);
					setLocalAiStartupStatus(
						runtime.device === 'webgpu'
							? 'Modelo local listo · WebGPU.'
							: 'Modelo local listo · CPU/WASM.',
					);
				} catch (error) {
					const detail = error instanceof Error ? error.message : String(error);
					setLocalAiStartupStatus(`No se pudo cargar el modelo: ${detail.slice(0, 140)}`);
					toast.error(
						'No se iniciaron los servicios: espera a que el modelo local se descargue y cargue.',
					);
					return;
				} finally {
					setIsPreparingLocalAi(false);
				}
			}

			await start(false);
			posthog.capture('twitch_service_started');
			markServiceStarted();
			setStatus(true);
			const confirmedStatus = await refreshStatus();
			trackVtuberStart(isRunning, confirmedStatus?.running === true);
			toast.success('Servicios iniciados');
		} catch (error) {
			console.error('Error al iniciar servicios:', error);
			toast.error(getAiErrorMessage(error));
			posthog.capture('twitch_service_start_failed', { code: getAiErrorCode(error) });
		} finally {
			startAttemptInFlight.current = false;
			setIsBusy(false);
		}
	};

	const handleStop = async () => {
		try {
			setIsBusy(true);
			await stop(false);
			posthog.capture('twitch_service_paused');
			stopServiceRuntime();
			setStatus(false);
			await refreshStatus();
			toast.success('Servicios pausados');
		} catch (error) {
			console.error('Error al detener servicios:', error);
			toast.error('No se pudieron detener los servicios');
		} finally {
			setIsBusy(false);
			setIsStopConfirmOpen(false);
		}
	};

	const handleClick = () => {
		if (isRunning) {
			setIsStopConfirmOpen(true);
			return;
		}
		if (isConfigured === false) {
			router.push('/conexiones');
			return;
		}
		void handleStart();
	};

	const active = isRunning;
	const isStatusUnknown = statusError && serviceStatus === null;
	const pillLabel = !statusLoaded
		? 'Verificando'
		: !isConfigured
			? 'Sin conexión'
			: isStatusUnknown
				? 'Sin datos'
				: active
					? 'Activo'
					: 'Inactivo';

	const pillTone = !statusLoaded
		? 'border-border bg-background text-muted-foreground'
		: !isConfigured || isStatusUnknown
			? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
			: active
				? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
				: 'border-border bg-background text-muted-foreground';
	const localAiProgressMatch = localAiStartupStatus.match(/Descargando modelo local:\s*(\d+)%/i);
	const localAiProgress = localAiProgressMatch ? Number(localAiProgressMatch[1]) : null;

	const description = !statusLoaded
		? 'Consultando el estado del servicio...'
		: isPreparingLocalAi
			? 'Los servicios están bloqueados mientras se descarga y carga el modelo local en este dispositivo.'
			: isConfigured === false
				? 'Conecta al menos una cuenta para iniciar.'
				: isStatusUnknown
					? 'No se pudo consultar el estado. Reintentando...'
					: active
						? 'La VTuber está activa y procesando eventos del stream.'
						: 'Inicia la VTuber para que comience a interactuar con tu chat.';

	if (!statusLoaded) {
		return <ServiceStartSkeleton />;
	}

	return (
		<>
			<div
				className={cn(
					'group relative flex h-full min-h-[200px] flex-col justify-between rounded-xl border p-5 transition-all duration-200',
					active
						? 'border-primary/40 bg-card shadow-xs'
						: 'border-border bg-card hover:border-primary/30',
				)}
			>
				<div>
					<div className='flex items-center justify-between'>
						<div
							className={cn(
								'flex size-10 items-center justify-center rounded-lg border transition-colors',
								active
									? 'border-primary/40 bg-primary/10 text-primary'
									: 'border-border bg-background text-muted-foreground',
							)}
						>
							{isBusy ? (
								<ThinkingOrb state='solving' size={64} speed={0.55} />
							) : (
								<Power className='size-5' />
							)}
						</div>
						<span
							className={cn(
								'flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
								pillTone,
							)}
						>
							<span
								className={cn(
									'size-1.5 rounded-full',
									!statusLoaded
										? 'bg-muted-foreground'
										: !isConfigured || isStatusUnknown
											? 'bg-amber-500'
											: active
												? 'animate-pulse bg-emerald-400'
												: 'bg-muted-foreground/60',
								)}
							/>
							{pillLabel}
						</span>
					</div>

					<div className='mt-4'>
						<h3 className='font-display font-semibold text-base text-foreground'>
							Servicio de Emisión
						</h3>
						<p className='mt-1 font-sans text-muted-foreground text-xs leading-relaxed'>
							{description}
						</p>
						{isPreparingLocalAi && (
							<div
								className='mt-3 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5'
								aria-live='polite'
							>
								<div className='flex items-center gap-2'>
									{localAiProgress === null ? (
										<LoaderCircle className='size-4 animate-spin text-primary' />
									) : (
										<Download className='size-4 text-primary' />
									)}
									<p className='font-medium text-foreground text-xs'>
										{localAiProgress === null
											? localAiStartupStatus || 'Cargando IA local…'
											: `Descargando modelo local · ${localAiProgress}%`}
									</p>
								</div>
								{localAiProgress !== null && (
									<div
										className='mt-2 h-1.5 overflow-hidden rounded-full bg-muted'
										role='progressbar'
										aria-label='Descarga del modelo local'
										aria-valuemin={0}
										aria-valuemax={100}
										aria-valuenow={localAiProgress}
										tabIndex={0}
									>
										<div
											className='h-full rounded-full bg-primary transition-[width] duration-300'
											style={{ width: `${localAiProgress}%` }}
										/>
									</div>
								)}
								<p className='mt-1 text-muted-foreground text-xs'>
									No puedes iniciar la VTuber hasta que termine. Solo se descarga una vez en este
									navegador.
								</p>
							</div>
						)}
					</div>
				</div>

				<div className='mt-5'>
					<Button
						type='button'
						onClick={handleClick}
						disabled={isBusy}
						className={cn(
							'h-9 w-full rounded-lg font-sans font-semibold text-xs transition-all',
							active
								? 'border border-border bg-card text-muted-foreground hover:bg-muted/50 hover:text-foreground'
								: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
						)}
					>
						{isBusy ? (
							<span>
								{active
									? 'Pausando...'
									: isPreparingLocalAi
										? 'Cargando modelo local…'
										: 'Iniciando...'}
							</span>
						) : active ? (
							<>
								<Pause size={14} />
								<span>Pausar servicios</span>
							</>
						) : (
							<>
								<Play size={14} className='fill-current' />
								<span>{isConfigured === false ? 'Ir a Conexiones' : 'Iniciar servicios'}</span>
							</>
						)}
					</Button>
				</div>
			</div>

			<Dialog open={isStopConfirmOpen} onOpenChange={setIsStopConfirmOpen}>
				<DialogContent className='w-[min(92vw,26rem)] border-border/80 bg-card p-6 shadow-2xl'>
					<DialogHeader className='gap-2 p-0 text-left'>
						<div className='flex size-10 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive'>
							<AlertTriangle className='size-5' />
						</div>
						<DialogTitle className='font-display font-semibold text-foreground text-lg'>
							¿Pausar servicios?
						</DialogTitle>
						<DialogDescription className='font-sans text-muted-foreground text-xs leading-relaxed'>
							Se detendrán el chat, EventSub y el monitor en vivo, pero tu sesión y configuración
							permanecerán guardadas.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter className='mt-4 flex flex-row items-center justify-end gap-2.5 p-0'>
						<Button
							type='button'
							variant='outline'
							onClick={() => setIsStopConfirmOpen(false)}
							disabled={isBusy}
							className='h-9 rounded-lg px-4 font-sans text-xs'
						>
							Cancelar
						</Button>
						<Button
							type='button'
							variant='destructive'
							onClick={() => void handleStop()}
							disabled={isBusy}
							className='h-9 rounded-lg px-4 font-sans font-semibold text-xs shadow-xs'
						>
							{isBusy ? 'Pausando...' : 'Confirmar pausa'}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
