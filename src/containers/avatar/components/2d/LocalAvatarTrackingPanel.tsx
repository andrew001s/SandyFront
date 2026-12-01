'use client';

import { vrmManager } from '@/lib/avatar/vrmManager';
import { avatar2dManager } from '@/lib/avatar2d/avatar2dManager';
import type { Avatar2dFaceTracking } from '@/lib/avatar2d/types';
import { Camera, Loader2, Mic, RotateCcw, ScanFace, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

type TrackingWorkerMessage =
	| { type: 'ready' }
	| { type: 'result'; frame: Avatar2dFaceTracking | null }
	| { type: 'error'; message: string };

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

function smoothFrame(
	previous: Avatar2dFaceTracking | null,
	next: Avatar2dFaceTracking,
): Avatar2dFaceTracking {
	if (!previous) return next;
	const alpha = 0.36;
	return {
		angleX: previous.angleX + (next.angleX - previous.angleX) * alpha,
		angleY: previous.angleY + (next.angleY - previous.angleY) * alpha,
		angleZ: previous.angleZ + (next.angleZ - previous.angleZ) * alpha,
		eyeLOpen: previous.eyeLOpen + (next.eyeLOpen - previous.eyeLOpen) * 0.65,
		eyeROpen: previous.eyeROpen + (next.eyeROpen - previous.eyeROpen) * 0.65,
		eyeBallX: previous.eyeBallX + (next.eyeBallX - previous.eyeBallX) * alpha,
		eyeBallY: previous.eyeBallY + (next.eyeBallY - previous.eyeBallY) * alpha,
		browLY: previous.browLY + (next.browLY - previous.browLY) * alpha,
		browRY: previous.browRY + (next.browRY - previous.browRY) * alpha,
		smile: previous.smile + (next.smile - previous.smile) * alpha,
		mouthOpen: previous.mouthOpen + (next.mouthOpen - previous.mouthOpen) * 0.65,
		vowel: previous.vowel + (next.vowel - previous.vowel) * alpha,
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
	const cameraWorkerRef = useRef<Worker | null>(null);
	const cameraFrameRequestRef = useRef<number | null>(null);
	const cameraPendingFrameRef = useRef(false);
	const cameraReadyRef = useRef(false);
	const lastVideoTimeRef = useRef(-1);
	const faceFrameRef = useRef<Avatar2dFaceTracking | null>(null);
	const rawFaceFrameRef = useRef<Avatar2dFaceTracking | null>(null);
	const calibrationRef = useRef<Pick<
		Avatar2dFaceTracking,
		'angleX' | 'angleY' | 'angleZ' | 'eyeBallX' | 'eyeBallY'
	> | null>(null);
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
		cameraWorkerRef.current?.terminate();
		cameraWorkerRef.current = null;
		for (const track of cameraStreamRef.current?.getTracks() ?? []) track.stop();
		cameraStreamRef.current = null;
		cameraReadyRef.current = false;
		cameraPendingFrameRef.current = false;
		faceFrameRef.current = null;
		rawFaceFrameRef.current = null;
		calibrationRef.current = null;
		if (videoRef.current) videoRef.current.srcObject = null;
		publishFaceFrame(null);
		setCameraStatus('idle');
		if (!microphoneActiveRef.current) {
			publishMouth(0, 0);
			publishSpeaking(false);
		}
	}, [publishFaceFrame, publishMouth, publishSpeaking]);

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
			cameraWorkerRef.current?.terminate();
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
		},
		[publishFaceFrame, publishMouth, publishSpeaking],
	);

	const handleWorkerMessage = useCallback(
		(event: MessageEvent<TrackingWorkerMessage>) => {
			const message = event.data;
			if (message.type === 'ready') {
				cameraReadyRef.current = true;
				setCameraStatus('active');
				return;
			}
			if (message.type === 'error') {
				cameraPendingFrameRef.current = false;
				stopCamera();
				setError(message.message);
				setCameraStatus('error');
				return;
			}
			cameraPendingFrameRef.current = false;
			const incoming = message.frame;
			if (!incoming) {
				faceFrameRef.current = null;
				rawFaceFrameRef.current = null;
				publishFaceFrame(null);
				setCameraStatus('no-face');
				if (!microphoneActiveRef.current) publishMouth(0, 0);
				return;
			}
			rawFaceFrameRef.current = incoming;

			const baseline = calibrationRef.current;
			const calibrated = baseline
				? {
						...incoming,
						angleX: incoming.angleX - baseline.angleX,
						angleY: incoming.angleY - baseline.angleY,
						angleZ: incoming.angleZ - baseline.angleZ,
						eyeBallX: incoming.eyeBallX - baseline.eyeBallX,
						eyeBallY: incoming.eyeBallY - baseline.eyeBallY,
					}
				: incoming;
			const smoothed = smoothFrame(faceFrameRef.current, calibrated);
			faceFrameRef.current = smoothed;
			publishFaceFrame(smoothed);
			if (!microphoneActiveRef.current) {
				publishMouth(smoothed.mouthOpen, smoothed.vowel);
				publishSpeaking(smoothed.mouthOpen > 0.06);
			}
			setCameraStatus('active');
		},
		[stopCamera, publishFaceFrame, publishMouth, publishSpeaking],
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

			const worker = new Worker('/face-tracking.worker.js', { type: 'module' });
			cameraWorkerRef.current = worker;
			worker.onmessage = handleWorkerMessage;
			worker.onerror = () => {
				stopCamera();
				setError('No se pudo cargar el motor local de seguimiento facial. Comprueba tu conexión.');
				setCameraStatus('error');
			};
			worker.postMessage({ type: 'init' });

			const capture = async () => {
				const video = videoRef.current;
				if (!video || !cameraReadyRef.current || cameraPendingFrameRef.current) return;
				if (
					video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
					video.currentTime === lastVideoTimeRef.current
				) {
					return;
				}
				lastVideoTimeRef.current = video.currentTime;
				cameraPendingFrameRef.current = true;
				try {
					const bitmap = await createImageBitmap(video);
					worker.postMessage({ type: 'frame', bitmap, timestamp: performance.now() }, [bitmap]);
				} catch {
					cameraPendingFrameRef.current = false;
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
		const frame = faceFrameRef.current;
		const rawFrame = rawFaceFrameRef.current;
		if (!frame || !rawFrame) return;
		calibrationRef.current = {
			angleX: rawFrame.angleX,
			angleY: rawFrame.angleY,
			angleZ: rawFrame.angleZ,
			eyeBallX: rawFrame.eyeBallX,
			eyeBallY: rawFrame.eyeBallY,
		};
		faceFrameRef.current = neutralFace;
		publishFaceFrame(neutralFace);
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
							title='Tomar la posición actual como centro'
						>
							<RotateCcw className='size-3.5' />
							Centrar
						</button>
					</div>
				</section>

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
