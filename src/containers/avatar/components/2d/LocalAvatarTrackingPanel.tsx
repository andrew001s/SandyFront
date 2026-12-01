'use client';

import { Switch } from '@/components/ui/switch';
import { FaceTrackingProcessor } from '@/lib/avatar/tracking/faceProcessor';
import { trackingSourceRegistry } from '@/lib/avatar/tracking/sourceRegistry';
import type { TrackingFrame, TrackingSourceStatus } from '@/lib/avatar/tracking/types';
import { vrmManager } from '@/lib/avatar/vrmManager';
import { avatar2dManager } from '@/lib/avatar2d/avatar2dManager';
import type { Avatar2dFaceTracking } from '@/lib/avatar2d/types';
import { Camera, Loader2, Mic, RotateCcw, ScanFace, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

type TrackingStatus = 'idle' | 'loading' | 'active' | 'no-face' | 'error';

const neutralFace: Avatar2dFaceTracking = {
	angleX: 0,
	angleY: 0,
	angleZ: 0,
	eyeLOpen: 1,
	eyeROpen: 1,
	eyeBallX: 0,
	eyeBallY: 0,
	browLY: 0,
	browRY: 0,
	smile: 0,
	mouthOpen: 0,
	vowel: 0,
};

function faceMouthToVrmVowels(mouthOpen: number, vowel: number) {
	const open = Math.max(0, Math.min(1, mouthOpen));
	const shape = Math.max(-1, Math.min(1, vowel));
	const stretched = Math.max(0, shape);
	const rounded = Math.max(0, -shape);
	return {
		A: open * (1 - Math.abs(shape) * 0.55),
		I: open * stretched,
		E: open * stretched * 0.55,
		U: open * rounded,
		O: open * rounded * 0.7,
	};
}

export function LocalAvatarTrackingPanel({
	onClose,
	open,
	target = 'avatar2d',
}: {
	onClose: () => void;
	open: boolean;
	target?: 'avatar2d' | 'vrm';
}) {
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const cameraStreamRef = useRef<MediaStream | null>(null);
	const cameraSourceRef = useRef<ReturnType<typeof trackingSourceRegistry.create> | null>(null);
	const cameraFrameRequestRef = useRef<number | null>(null);
	const enabledFeaturesRef = useRef({ pose: false, hands: false });
	const lastVideoTimeRef = useRef(-1);
	const faceProcessorRef = useRef(new FaceTrackingProcessor());
	const faceFrameRef = useRef<Avatar2dFaceTracking | null>(null);
	const rawFaceFrameRef = useRef<Avatar2dFaceTracking | null>(null);
	const microphoneStreamRef = useRef<MediaStream | null>(null);
	const microphoneContextRef = useRef<AudioContext | null>(null);
	const microphoneAnalyserRef = useRef<AnalyserNode | null>(null);
	const microphoneFrameRequestRef = useRef<number | null>(null);
	const microphoneActiveRef = useRef(false);
	const microphoneLevelRef = useRef(0);
	const [cameraStatus, setCameraStatus] = useState<TrackingStatus>('idle');
	const [microphoneActive, setMicrophoneActive] = useState(false);
	const [microphoneLevel, setMicrophoneLevel] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const [poseEnabled, setPoseEnabled] = useState(false);
	const [handsEnabled, setHandsEnabled] = useState(false);
	const [calibrating, setCalibrating] = useState(false);
	const [calibrationProgress, setCalibrationProgress] = useState(0);
	const [inferenceMs, setInferenceMs] = useState(0);
	const [trackingDelegate, setTrackingDelegate] = useState('');
	const [optionalErrors, setOptionalErrors] = useState<Record<string, string>>({});
	const [sensitivity, setSensitivity] = useState(1);
	const publishFaceFrame = useCallback(
		(frame: Avatar2dFaceTracking | null) => {
			if (target === 'vrm') vrmManager.setFaceTracking(frame);
			else avatar2dManager.setFaceTracking(frame);
		},
		[target],
	);
	const publishMouth = useCallback(
		(mouthOpen: number, vowel: number) => {
			if (target === 'vrm') vrmManager.setVowels(faceMouthToVrmVowels(mouthOpen, vowel));
			else avatar2dManager.setMouthParams(mouthOpen, vowel);
		},
		[target],
	);
	const publishSpeaking = useCallback(
		(speaking: boolean) => {
			if (target === 'avatar2d') avatar2dManager.setSpeaking(speaking);
		},
		[target],
	);

	const stopCamera = useCallback(() => {
		if (cameraFrameRequestRef.current !== null) {
			cancelAnimationFrame(cameraFrameRequestRef.current);
			cameraFrameRequestRef.current = null;
		}
		void cameraSourceRef.current?.stop();
		cameraSourceRef.current = null;
		for (const track of cameraStreamRef.current?.getTracks() ?? []) track.stop();
		cameraStreamRef.current = null;
		faceFrameRef.current = null;
		rawFaceFrameRef.current = null;
		faceProcessorRef.current.reset();
		setCalibrationProgress(0);
		setCalibrating(false);
		if (videoRef.current) videoRef.current.srcObject = null;
		publishFaceFrame(null);
		if (target === 'vrm') {
			vrmManager.setPoseTracking(null);
			vrmManager.setHandTracking(null);
		}
		setCameraStatus('idle');
		if (!microphoneActiveRef.current) {
			publishMouth(0, 0);
			publishSpeaking(false);
		}
	}, [publishFaceFrame, publishMouth, publishSpeaking, target]);

	const stopMicrophone = useCallback(async () => {
		if (microphoneFrameRequestRef.current !== null) {
			cancelAnimationFrame(microphoneFrameRequestRef.current);
			microphoneFrameRequestRef.current = null;
		}
		microphoneActiveRef.current = false;
		for (const track of microphoneStreamRef.current?.getTracks() ?? []) track.stop();
		microphoneStreamRef.current = null;
		microphoneAnalyserRef.current = null;
		const audioContext = microphoneContextRef.current;
		microphoneContextRef.current = null;
		if (audioContext && audioContext.state !== 'closed') await audioContext.close();
		microphoneLevelRef.current = 0;
		setMicrophoneActive(false);
		setMicrophoneLevel(0);
		const face = faceFrameRef.current;
		publishMouth(face?.mouthOpen ?? 0, face?.vowel ?? 0);
		publishSpeaking((face?.mouthOpen ?? 0) > 0.06);
	}, [publishMouth, publishSpeaking]);

	useEffect(
		() => () => {
			if (cameraFrameRequestRef.current !== null)
				cancelAnimationFrame(cameraFrameRequestRef.current);
			void cameraSourceRef.current?.stop();
			for (const track of cameraStreamRef.current?.getTracks() ?? []) track.stop();
			if (microphoneFrameRequestRef.current !== null) {
				cancelAnimationFrame(microphoneFrameRequestRef.current);
			}
			for (const track of microphoneStreamRef.current?.getTracks() ?? []) track.stop();
			const context = microphoneContextRef.current;
			if (context && context.state !== 'closed') void context.close();
			publishFaceFrame(null);
			publishMouth(0, 0);
			publishSpeaking(false);
			if (target === 'vrm') {
				vrmManager.setPoseTracking(null);
				vrmManager.setHandTracking(null);
			}
		},
		[publishFaceFrame, publishMouth, publishSpeaking, target],
	);

	const handleTrackingFrame = useCallback(
		(frame: TrackingFrame) => {
			setInferenceMs(frame.inferenceMs);
			if ('face' in frame) {
				const incoming = frame.face ?? null;
				rawFaceFrameRef.current = incoming;
				if (!incoming) {
					faceFrameRef.current = null;
					publishFaceFrame(null);
					setCameraStatus('no-face');
					if (!microphoneActiveRef.current) publishMouth(0, 0);
				} else {
					const processed = faceProcessorRef.current.process(incoming, frame.timestamp);
					faceFrameRef.current = processed;
					publishFaceFrame(processed);
					if (!microphoneActiveRef.current) {
						publishMouth(processed.mouthOpen, processed.vowel);
						publishSpeaking(processed.mouthOpen > 0.06);
					}
					setCameraStatus('active');
				}
				setCalibrationProgress(faceProcessorRef.current.calibrationProgress);
				setCalibrating(faceProcessorRef.current.isCalibrating);
			}
			if (target === 'vrm' && 'pose' in frame) vrmManager.setPoseTracking(frame.pose ?? null);
			if (target === 'vrm' && 'hands' in frame) vrmManager.setHandTracking(frame.hands ?? null);
		},
		[publishFaceFrame, publishMouth, publishSpeaking, target],
	);
	const handleSourceStatus = useCallback(
		(status: TrackingSourceStatus) => {
			if (status.type === 'error') {
				void stopCamera();
				setError(status.message ?? 'Falló el motor local de tracking.');
				setCameraStatus('error');
				return;
			}
			setTrackingDelegate(status.features?.delegate ?? '');
			setOptionalErrors(status.features?.errors ?? {});
			if (status.type === 'ready') setCameraStatus('active');
		},
		[stopCamera],
	);

	const startCamera = async () => {
		setError(null);
		setCameraStatus('loading');
		try {
			if (!navigator.mediaDevices?.getUserMedia) {
				throw new Error('Este navegador no permite usar la cámara en esta página.');
			}
			const stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
				audio: false,
			});
			cameraStreamRef.current = stream;
			if (!videoRef.current) throw new Error('No se encontró el visor de cámara.');
			videoRef.current.srcObject = stream;
			await videoRef.current.play();

			const source = trackingSourceRegistry.create('mediapipe-camera');
			cameraSourceRef.current = source;
			await source.start(handleTrackingFrame, handleSourceStatus, {
				face: true,
				...enabledFeaturesRef.current,
			});

			const capture = async () => {
				const video = videoRef.current;
				const activeSource = cameraSourceRef.current;
				if (!video || !activeSource?.ready) return;
				if (
					video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
					video.currentTime === lastVideoTimeRef.current
				) {
					return;
				}
				lastVideoTimeRef.current = video.currentTime;
				try {
					const bitmap = await createImageBitmap(video);
					if (!activeSource.process(bitmap, performance.now())) bitmap.close();
				} catch {
					// Reintentar con el siguiente fotograma si createImageBitmap falla.
				}
			};
			const frameLoop = () => {
				void capture().finally(() => {
					if (cameraStreamRef.current) {
						cameraFrameRequestRef.current = requestAnimationFrame(frameLoop);
					}
				});
			};
			cameraFrameRequestRef.current = requestAnimationFrame(frameLoop);
		} catch (cause) {
			for (const track of cameraStreamRef.current?.getTracks() ?? []) track.stop();
			cameraStreamRef.current = null;
			setCameraStatus('error');
			setError(
				cause instanceof Error ? cause.message : 'No se pudo activar el seguimiento facial.',
			);
		}
	};

	const startMicrophone = async () => {
		setError(null);
		try {
			if (!navigator.mediaDevices?.getUserMedia) {
				throw new Error('Este navegador no permite usar el micrófono en esta página.');
			}
			const stream = await navigator.mediaDevices.getUserMedia({
				audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
				video: false,
			});
			microphoneStreamRef.current = stream;
			const context = new AudioContext();
			microphoneContextRef.current = context;
			await context.resume();
			const analyser = context.createAnalyser();
			analyser.fftSize = 512;
			context.createMediaStreamSource(stream).connect(analyser);
			microphoneAnalyserRef.current = analyser;
			microphoneActiveRef.current = true;
			setMicrophoneActive(true);
			const samples = new Float32Array(analyser.fftSize);
			let lastUiUpdate = 0;
			const readLevel = (now: number) => {
				if (!microphoneActiveRef.current) return;
				analyser.getFloatTimeDomainData(samples);
				let sum = 0;
				for (const sample of samples) sum += sample * sample;
				const rms = Math.sqrt(sum / samples.length);
				const target = Math.max(0, Math.min(1, (rms - 0.012) * 8));
				microphoneLevelRef.current += (target - microphoneLevelRef.current) * 0.38;
				const level = microphoneLevelRef.current;
				publishMouth(level, 0);
				publishSpeaking(level > 0.055);
				if (now - lastUiUpdate > 100) {
					lastUiUpdate = now;
					setMicrophoneLevel(level);
				}
				microphoneFrameRequestRef.current = requestAnimationFrame(readLevel);
			};
			microphoneFrameRequestRef.current = requestAnimationFrame(readLevel);
		} catch (cause) {
			await stopMicrophone();
			setError(cause instanceof Error ? cause.message : 'No se pudo activar el micrófono.');
		}
	};

	const calibrateCenter = () => {
		const rawFrame = rawFaceFrameRef.current;
		if (!rawFrame) return;
		faceFrameRef.current = neutralFace;
		faceProcessorRef.current.beginCalibration();
		setCalibrationProgress(0);
		setCalibrating(true);
	};
	const updateSensitivity = (value: number) => {
		setSensitivity(value);
		faceProcessorRef.current.setSensitivity(value);
	};

	const updateFeature = (feature: 'pose' | 'hands', enabled: boolean) => {
		const next = { ...enabledFeaturesRef.current, [feature]: enabled };
		enabledFeaturesRef.current = next;
		if (feature === 'pose') setPoseEnabled(enabled);
		else setHandsEnabled(enabled);
		if (cameraSourceRef.current?.ready) {
			cameraSourceRef.current.setFeatures({ face: true, ...next });
			if (target === 'vrm' && !enabled) {
				if (feature === 'pose') vrmManager.setPoseTracking(null);
				else vrmManager.setHandTracking(null);
			}
		}
	};

	const cameraLabel =
		cameraStatus === 'loading'
			? 'Preparando cámara…'
			: cameraStatus === 'active'
				? 'Rostro detectado'
				: cameraStatus === 'no-face'
					? 'Busca tu rostro en la cámara'
					: cameraStatus === 'error'
						? 'No se pudo activar la cámara'
						: 'Cámara apagada';

	return (
		<section
			hidden={!open}
			className='pointer-events-auto absolute right-3 bottom-20 left-3 z-30 max-h-[calc(100%-6rem)] overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-xl md:top-4 md:right-20 md:bottom-auto md:left-auto md:max-h-[calc(100%-2rem)] md:w-[360px]'
		>
			<header className='mb-4 flex items-center justify-between gap-3'>
				<div className='flex items-center gap-2'>
					<div className='flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary'>
						<ScanFace className='size-4.5' />
					</div>
					<div>
						<h2 className='font-semibold text-sm'>Tracking local</h2>
						<p className='text-muted-foreground text-xs'>
							Cierra el panel; el tracking seguirá activo.
						</p>
					</div>
				</div>
				<button
					type='button'
					onClick={onClose}
					aria-label='Ocultar panel; el seguimiento seguirá activo'
					className='flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground'
				>
					<X className='size-4' />
				</button>
			</header>

			<div className='space-y-4'>
				<section className='space-y-3 rounded-lg border border-border bg-background/60 p-3'>
					<div className='flex items-center justify-between gap-2'>
						<div className='flex items-center gap-2 font-medium text-sm'>
							<Camera className='size-4 text-primary' />
							Cámara y rostro
						</div>
						<span className='text-[11px] text-muted-foreground'>{cameraLabel}</span>
					</div>
					<video
						ref={videoRef}
						aria-label='Vista previa local de la cámara'
						hidden={cameraStatus === 'idle' || cameraStatus === 'error'}
						className='aspect-video w-full rounded-md bg-black object-cover [transform:scaleX(-1)]'
						playsInline
						muted
						autoPlay
					/>
					<div className='flex gap-2'>
						{cameraStatus === 'idle' || cameraStatus === 'error' ? (
							<button
								type='button'
								onClick={() => void startCamera()}
								className='flex min-h-9 flex-1 items-center justify-center gap-2 rounded-md bg-primary px-3 font-medium text-primary-foreground text-xs hover:bg-primary/90'
							>
								<Camera className='size-4' />
								Activar cámara
							</button>
						) : (
							<button
								type='button'
								onClick={stopCamera}
								className='flex min-h-9 flex-1 items-center justify-center gap-2 rounded-md border border-border px-3 font-medium text-xs hover:bg-muted'
							>
								{cameraStatus === 'loading' ? (
									<Loader2 className='size-4 animate-spin' />
								) : (
									<Camera className='size-4' />
								)}
								Apagar cámara
							</button>
						)}
						<button
							type='button'
							onClick={calibrateCenter}
							disabled={!faceFrameRef.current}
							className='flex min-h-9 items-center justify-center gap-2 rounded-md border border-border px-3 font-medium text-xs hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40'
							title='Promediar 30 fotogramas para centrar la cabeza'
						>
							<RotateCcw className='size-3.5' />
							{calibrating ? `${Math.round(calibrationProgress * 100)}%` : 'Centrar'}
						</button>
					</div>
					<label className='block space-y-1.5 text-xs' htmlFor='tracking-sensitivity'>
						<span className='flex items-center justify-between'>
							<span>Sensibilidad de cabeza y mirada</span>
							<output>{sensitivity.toFixed(1)}×</output>
						</span>
						<input
							id='tracking-sensitivity'
							type='range'
							min={0.5}
							max={2.5}
							step={0.1}
							value={sensitivity}
							onChange={(event) => updateSensitivity(Number(event.currentTarget.value))}
							className='w-full accent-primary'
						/>
					</label>
					{trackingDelegate && (
						<p className='text-[10px] text-muted-foreground'>
							Procesamiento local {trackingDelegate}
						</p>
					)}
				</section>

				{target === 'vrm' && (
					<section className='space-y-3 rounded-lg border border-border bg-background/60 p-3'>
						<h3 className='font-medium text-sm'>Seguimiento adicional</h3>
						<label
							className='flex items-center justify-between gap-3 text-xs'
							htmlFor='tracking-pose'
						>
							<span>
								<span className='block font-medium'>Brazos</span>
								<span className='text-muted-foreground'>15 análisis por segundo</span>
							</span>
							<Switch
								id='tracking-pose'
								checked={poseEnabled}
								onCheckedChange={(value) => updateFeature('pose', value)}
							/>
						</label>
						<label
							className='flex items-center justify-between gap-3 text-xs'
							htmlFor='tracking-hands'
						>
							<span>
								<span className='block font-medium'>Dedos</span>
								<span className='text-muted-foreground'>24 análisis por segundo</span>
							</span>
							<Switch
								id='tracking-hands'
								checked={handsEnabled}
								onCheckedChange={(value) => updateFeature('hands', value)}
							/>
						</label>
						{(optionalErrors.pose || optionalErrors.hands) && (
							<output className='text-[11px] text-amber-600'>
								{optionalErrors.pose && 'No se cargó el modelo corporal. '}
								{optionalErrors.hands && 'No se cargó el modelo de manos.'}
							</output>
						)}
						{cameraStatus === 'active' && inferenceMs > 0 && (
							<p className='text-[10px] text-muted-foreground'>
								Inferencia: {inferenceMs.toFixed(1)} ms por fotograma reciente
							</p>
						)}
					</section>
				)}

				<section className='space-y-3 rounded-lg border border-border bg-background/60 p-3'>
					<div className='flex items-center justify-between gap-2'>
						<div className='flex items-center gap-2 font-medium text-sm'>
							<Mic className='size-4 text-primary' />
							Micrófono y lip sync
						</div>
						<span className='text-muted-foreground text-xs'>
							{microphoneActive ? 'Activo' : 'Apagado'}
						</span>
					</div>
					<div
						role='meter'
						aria-label='Nivel local del micrófono'
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={Math.round(microphoneLevel * 100)}
						className='h-2 overflow-hidden rounded-full bg-muted'
					>
						<div
							className='h-full rounded-full bg-primary transition-[width] duration-75'
							style={{ width: `${microphoneLevel * 100}%` }}
						/>
					</div>
					<button
						type='button'
						onClick={() => (microphoneActive ? void stopMicrophone() : void startMicrophone())}
						className={`flex min-h-9 w-full items-center justify-center gap-2 rounded-md px-3 font-medium text-xs ${microphoneActive ? 'border border-border hover:bg-muted' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}
					>
						<Mic className='size-4' />
						{microphoneActive ? 'Apagar micrófono' : 'Activar micrófono'}
					</button>
				</section>

				<p className='text-[11px] text-muted-foreground leading-4'>
					El video y el audio se procesan en este dispositivo y no se envían. Solo se sincronizan
					los parámetros calculados del avatar con el overlay; no se transcribe el audio.
				</p>
				{error && (
					<p role='alert' className='text-destructive text-xs'>
						{error}
					</p>
				)}
			</div>
		</section>
	);
}
