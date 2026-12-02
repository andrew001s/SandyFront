'use client';

import { Switch } from '@/components/ui/switch';
import { FaceTrackingProcessor } from '@/lib/avatar/tracking/faceProcessor';
import { trackingSourceRegistry } from '@/lib/avatar/tracking/sourceRegistry';
import type {
	TrackingFrame,
	TrackingHand,
	TrackingLandmark,
	TrackingSourceStatus,
} from '@/lib/avatar/tracking/types';
import { vrmManager } from '@/lib/avatar/vrmManager';
import { avatar2dManager } from '@/lib/avatar2d/avatar2dManager';
import type { Avatar2dFaceTracking } from '@/lib/avatar2d/types';
import { Camera, Loader2, Mic, RotateCcw, ScanFace, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

type TrackingStatus = 'idle' | 'loading' | 'active' | 'no-face' | 'error';
type ArmTrackingStatus = 'off' | 'camera-off' | 'searching' | 'none' | 'partial' | 'ready';

const BODY_MIRROR_PAIRS = [
	[11, 12],
	[13, 14],
	[15, 16],
	[17, 18],
	[19, 20],
	[21, 22],
] as const;
const POSE_CONNECTIONS: Array<[number, number]> = [
	[11, 12],
	[11, 13],
	[13, 15],
	[12, 14],
	[14, 16],
	[11, 23],
	[12, 24],
	[23, 24],
	[15, 17],
	[15, 19],
	[15, 21],
	[16, 18],
	[16, 20],
	[16, 22],
];
const HAND_CONNECTIONS: Array<[number, number]> = [
	[0, 1],
	[1, 2],
	[2, 3],
	[3, 4],
	[0, 5],
	[5, 6],
	[6, 7],
	[7, 8],
	[5, 9],
	[9, 10],
	[10, 11],
	[11, 12],
	[9, 13],
	[13, 14],
	[14, 15],
	[15, 16],
	[13, 17],
	[17, 18],
	[18, 19],
	[19, 20],
	[0, 17],
];

function mirrorLandmarks(landmarks: TrackingLandmark[], width: number): TrackingLandmark[] {
	const mirrored = landmarks.map((point) => ({ ...point, x: width - point.x }));
	for (const [left, right] of BODY_MIRROR_PAIRS) {
		[mirrored[left], mirrored[right]] = [mirrored[right] ?? mirrored[left], mirrored[left]];
	}
	return mirrored;
}

function mirrorTrackedHands(hands: TrackingHand[], width: number): TrackingHand[] {
	return hands.map((hand) => ({
		side: hand.side === 'left' ? 'right' : 'left',
		landmarks: hand.landmarks.map((point) => ({ ...point, x: width - point.x })),
	}));
}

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
	const trackingCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const trackingOverlayRef = useRef({
		face: [] as TrackingLandmark[],
		faceConnections: [] as Array<[number, number]>,
		pose: [] as TrackingLandmark[],
		hands: [] as TrackingHand[],
		width: 0,
		height: 0,
	});
	const bodyMirrorRef = useRef(true);
	const privacyPreviewRef = useRef(false);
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
	const [armTrackingStatus, setArmTrackingStatus] = useState<ArmTrackingStatus>('off');
	const [handsEnabled, setHandsEnabled] = useState(false);
	const [handsDetected, setHandsDetected] = useState(0);
	const [detectedHandSides, setDetectedHandSides] = useState<Array<'left' | 'right'>>([]);
	const [calibrating, setCalibrating] = useState(false);
	const [calibrationProgress, setCalibrationProgress] = useState(0);
	const [calibrationComplete, setCalibrationComplete] = useState(false);
	const [trackingDelegate, setTrackingDelegate] = useState('');
	const [optionalErrors, setOptionalErrors] = useState<Record<string, string>>({});
	const [sensitivity, setSensitivity] = useState(1);
	const [mirrorHorizontal, setMirrorHorizontal] = useState(true);
	const [mirrorBodyTracking, setMirrorBodyTracking] = useState(true);
	const [privacyPreview, setPrivacyPreview] = useState(false);
	const [mediaDevices, setMediaDevices] = useState<MediaDeviceInfo[]>([]);
	const [cameraDeviceId, setCameraDeviceId] = useState('');
	const [microphoneDeviceId, setMicrophoneDeviceId] = useState('');
	const refreshMediaDevices = useCallback(async () => {
		if (!navigator.mediaDevices?.enumerateDevices) return;
		try {
			setMediaDevices(await navigator.mediaDevices.enumerateDevices());
		} catch {
			// El selector seguirá usando el dispositivo predeterminado.
		}
	}, []);
	useEffect(() => {
		void refreshMediaDevices();
		navigator.mediaDevices?.addEventListener('devicechange', refreshMediaDevices);
		return () => navigator.mediaDevices?.removeEventListener('devicechange', refreshMediaDevices);
	}, [refreshMediaDevices]);
	useEffect(() => {
		if (!open || cameraStatus === 'idle' || cameraStatus === 'error') return;
		let animationFrame = 0;
		const drawPreview = () => {
			const canvas = trackingCanvasRef.current;
			const video = videoRef.current;
			const context = canvas?.getContext('2d');
			if (!canvas || !context) return;
			const bounds = canvas.getBoundingClientRect();
			const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
			const width = Math.max(1, Math.round(bounds.width * pixelRatio));
			const height = Math.max(1, Math.round(bounds.height * pixelRatio));
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
			}
			context.setTransform(1, 0, 0, 1, 0, 0);
			context.fillStyle = privacyPreviewRef.current ? '#10142b' : '#05070e';
			context.fillRect(0, 0, width, height);
			context.scale(pixelRatio, pixelRatio);
			const previewWidth = bounds.width;
			const previewHeight = bounds.height;
			const sourceWidth = video?.videoWidth || trackingOverlayRef.current.width;
			const sourceHeight = video?.videoHeight || trackingOverlayRef.current.height;
			if (sourceWidth > 0 && sourceHeight > 0) {
				const scale = Math.max(previewWidth / sourceWidth, previewHeight / sourceHeight);
				const offsetX = (previewWidth - sourceWidth * scale) / 2;
				const offsetY = (previewHeight - sourceHeight * scale) / 2;
				context.save();
				context.translate(previewWidth, 0);
				context.scale(-1, 1);
				context.translate(offsetX, offsetY);
				context.scale(scale, scale);
				if (
					!privacyPreviewRef.current &&
					video &&
					video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
				) {
					context.drawImage(video, 0, 0, sourceWidth, sourceHeight);
				}

				const drawConnections = (
					points: TrackingLandmark[],
					connections: Array<[number, number]>,
					color: string,
				) => {
					context.beginPath();
					for (const [start, end] of connections) {
						const from = points[start];
						const to = points[end];
						if (!from || !to) continue;
						context.moveTo(from.x, from.y);
						context.lineTo(to.x, to.y);
					}
					context.strokeStyle = color;
					context.lineWidth = Math.max(0.6, 1 / scale);
					context.stroke();
				};
				const overlay = trackingOverlayRef.current;
				drawConnections(overlay.face, overlay.faceConnections, '#70f4dfbb');
				drawConnections(overlay.pose, POSE_CONNECTIONS, '#f2db69');
				for (const hand of overlay.hands) {
					drawConnections(hand.landmarks, HAND_CONNECTIONS, '#ff75ca');
					context.fillStyle = '#fff0fa';
					for (const point of hand.landmarks) {
						context.beginPath();
						context.arc(point.x, point.y, 2 / scale, 0, Math.PI * 2);
						context.fill();
					}
				}
				context.restore();
			}
			animationFrame = requestAnimationFrame(drawPreview);
		};
		animationFrame = requestAnimationFrame(drawPreview);
		return () => {
			cancelAnimationFrame(animationFrame);
			const canvas = trackingCanvasRef.current;
			const context = canvas?.getContext('2d');
			if (canvas && context) {
				context.setTransform(1, 0, 0, 1, 0, 0);
				context.clearRect(0, 0, canvas.width, canvas.height);
			}
		};
	}, [cameraStatus, open]);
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
		const previewContext = trackingCanvasRef.current?.getContext('2d');
		if (trackingCanvasRef.current && previewContext) {
			previewContext.setTransform(1, 0, 0, 1, 0, 0);
			previewContext.clearRect(
				0,
				0,
				trackingCanvasRef.current.width,
				trackingCanvasRef.current.height,
			);
		}
		trackingOverlayRef.current = {
			face: [],
			faceConnections: trackingOverlayRef.current.faceConnections,
			pose: [],
			hands: [],
			width: 0,
			height: 0,
		};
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
		setHandsDetected(0);
		setDetectedHandSides([]);
		setArmTrackingStatus(poseEnabled ? 'camera-off' : 'off');
		if (!microphoneActiveRef.current) {
			publishMouth(0, 0);
			publishSpeaking(false);
		}
	}, [poseEnabled, publishFaceFrame, publishMouth, publishSpeaking, target]);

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
			const overlay = trackingOverlayRef.current;
			overlay.width = frame.imageWidth ?? overlay.width;
			overlay.height = frame.imageHeight ?? overlay.height;
			if ('faceLandmarks' in frame) overlay.face = frame.faceLandmarks ?? [];
			if (frame.faceMeshConnections) overlay.faceConnections = frame.faceMeshConnections;
			if ('pose' in frame) overlay.pose = frame.pose ?? [];
			if ('hands' in frame) overlay.hands = frame.hands ?? [];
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
				const isCalibrating = faceProcessorRef.current.isCalibrating;
				setCalibrating(isCalibrating);
				if (!isCalibrating && faceProcessorRef.current.calibrationProgress === 1) {
					setCalibrationComplete(true);
				}
			}
			if (target === 'vrm' && 'pose' in frame) {
				const landmarks = frame.pose ?? [];
				const visibleArms = [
					[11, 13, 15],
					[12, 14, 16],
				].filter((indices) =>
					indices.every((index) => {
						const point = landmarks[index];
						return point && (point.visibility ?? point.presence ?? 1) >= 0.35;
					}),
				).length;
				setArmTrackingStatus(visibleArms === 2 ? 'ready' : visibleArms === 1 ? 'partial' : 'none');
				vrmManager.setPoseTracking(
					bodyMirrorRef.current && frame.imageWidth
						? mirrorLandmarks(landmarks, frame.imageWidth)
						: landmarks,
				);
			}
			if (target === 'vrm' && 'hands' in frame) {
				const hands = frame.hands ?? [];
				setHandsDetected(hands.length);
				setDetectedHandSides(hands.map(({ side }) => side));
				vrmManager.setHandTracking(
					bodyMirrorRef.current && frame.imageWidth
						? mirrorTrackedHands(hands, frame.imageWidth)
						: hands,
				);
			}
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

	const startCamera = async (requestedDeviceId = cameraDeviceId) => {
		if (cameraStreamRef.current || cameraSourceRef.current) stopCamera();
		setError(null);
		setCameraStatus('loading');
		if (poseEnabled) setArmTrackingStatus('searching');
		try {
			if (!navigator.mediaDevices?.getUserMedia) {
				throw new Error('Este navegador no permite usar la cámara en esta página.');
			}
			const stream = await navigator.mediaDevices.getUserMedia({
				video: {
					...(requestedDeviceId
						? { deviceId: { exact: requestedDeviceId } }
						: { facingMode: 'user' }),
					width: { ideal: 640 },
					height: { ideal: 480 },
				},
				audio: false,
			});
			cameraStreamRef.current = stream;
			await refreshMediaDevices();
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

	const startMicrophone = async (requestedDeviceId = microphoneDeviceId) => {
		setError(null);
		try {
			if (!navigator.mediaDevices?.getUserMedia) {
				throw new Error('Este navegador no permite usar el micrófono en esta página.');
			}
			if (microphoneStreamRef.current) await stopMicrophone();
			const stream = await navigator.mediaDevices.getUserMedia({
				audio: {
					...(requestedDeviceId ? { deviceId: { exact: requestedDeviceId } } : {}),
					echoCancellation: true,
					noiseSuppression: true,
					autoGainControl: false,
				},
				video: false,
			});
			microphoneStreamRef.current = stream;
			await refreshMediaDevices();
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
		if (!rawFrame || calibrating) return;
		setCalibrationComplete(false);
		faceFrameRef.current = neutralFace;
		publishFaceFrame(neutralFace);
		faceProcessorRef.current.beginCalibration();
		setCalibrationProgress(0);
		setCalibrating(true);
	};
	useEffect(() => {
		if (!calibrationComplete) return;
		const timeout = window.setTimeout(() => setCalibrationComplete(false), 2200);
		return () => window.clearTimeout(timeout);
	}, [calibrationComplete]);
	const updateSensitivity = (value: number) => {
		setSensitivity(value);
		faceProcessorRef.current.setSensitivity(value);
	};
	const updateMirrorHorizontal = (value: boolean) => {
		setMirrorHorizontal(value);
		faceProcessorRef.current.setMirrorX(value);
	};

	const updateFeature = (feature: 'pose' | 'hands', enabled: boolean) => {
		const next = { ...enabledFeaturesRef.current, [feature]: enabled };
		enabledFeaturesRef.current = next;
		if (feature === 'pose') {
			setPoseEnabled(enabled);
			setArmTrackingStatus(enabled ? 'searching' : 'off');
			if (!enabled) trackingOverlayRef.current.pose = [];
		} else {
			setHandsEnabled(enabled);
			setHandsDetected(0);
			setDetectedHandSides([]);
			if (!enabled) trackingOverlayRef.current.hands = [];
		}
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
					<label className='block space-y-1 text-xs'>
						<span className='text-muted-foreground'>Dispositivo de cámara</span>
						<select
							value={cameraDeviceId}
							onChange={(event) => {
								const id = event.currentTarget.value;
								setCameraDeviceId(id);
								if (cameraStreamRef.current) void startCamera(id);
							}}
							className='min-h-9 w-full rounded-md border border-border bg-background px-2 text-xs'
						>
							<option value=''>Cámara predeterminada</option>
							{mediaDevices
								.filter((device) => device.kind === 'videoinput')
								.map((device, index) => (
									<option key={device.deviceId} value={device.deviceId}>
										{device.label || `Cámara ${index + 1}`}
									</option>
								))}
						</select>
					</label>
					<div className='relative aspect-video w-full overflow-hidden rounded-md bg-black'>
						<video
							ref={videoRef}
							className='pointer-events-none absolute inset-0 size-full opacity-0'
							playsInline
							muted
							autoPlay
						/>
						<canvas
							ref={trackingCanvasRef}
							role='img'
							aria-label={
								privacyPreview
									? 'Vista privada con malla de seguimiento, sin imagen de cámara'
									: 'Vista de cámara con mallas de rostro y manos'
							}
							className='absolute inset-0 size-full'
						/>
						{privacyPreview && cameraStatus !== 'idle' && cameraStatus !== 'error' && (
							<span className='absolute top-2 left-2 rounded-full border border-primary/30 bg-background/90 px-2 py-1 font-medium text-[10px] text-primary'>
								Vista privada · solo malla
							</span>
						)}
					</div>
					<label className='flex items-start gap-2 text-xs'>
						<input
							type='checkbox'
							checked={privacyPreview}
							onChange={(event) => {
								privacyPreviewRef.current = event.currentTarget.checked;
								setPrivacyPreview(event.currentTarget.checked);
							}}
							className='mt-0.5 accent-primary'
						/>
						<span>
							<span className='block font-medium'>Modo incógnito</span>
							<span className='text-muted-foreground'>
								Oculta el video; muestra solo la malla local.
							</span>
						</span>
					</label>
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
							disabled={!faceFrameRef.current || calibrating}
							className='flex min-h-9 items-center justify-center gap-2 rounded-md border border-border px-3 font-medium text-xs hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40'
							title='Mantén la cabeza quieta para calibrar su posición neutral'
						>
							{calibrating ? (
								<Loader2 className='size-3.5 animate-spin' />
							) : (
								<RotateCcw className='size-3.5' />
							)}
							{calibrating
								? `Calibrando ${Math.round(calibrationProgress * 100)}%`
								: calibrationComplete
									? 'Centrado'
									: 'Centrar'}
						</button>
					</div>
					{calibrating && (
						<p className='text-[11px] text-muted-foreground'>
							Mira al frente y mantén la cabeza quieta unos segundos.
						</p>
					)}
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
					<label className='flex items-center gap-2 text-xs'>
						<input
							type='checkbox'
							checked={mirrorHorizontal}
							onChange={(event) => updateMirrorHorizontal(event.currentTarget.checked)}
							className='accent-primary'
						/>
						Espejo horizontal (invierte izquierda y derecha)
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
							htmlFor='tracking-body-mirror'
						>
							<span>
								<span className='block font-medium'>Espejo corporal</span>
								<span className='text-muted-foreground'>Invierte izquierda y derecha.</span>
							</span>
							<Switch
								id='tracking-body-mirror'
								checked={mirrorBodyTracking}
								onCheckedChange={(value) => {
									bodyMirrorRef.current = value;
									setMirrorBodyTracking(value);
									const current = trackingOverlayRef.current;
									const poseForRig =
										value && current.width > 0
											? mirrorLandmarks(current.pose, current.width)
											: current.pose;
									const handsForRig =
										value && current.width > 0
											? mirrorTrackedHands(current.hands, current.width)
											: current.hands;
									vrmManager.setPoseTracking(poseForRig);
									vrmManager.setHandTracking(handsForRig);
								}}
							/>
						</label>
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
						{poseEnabled && (
							<output className='block text-[11px] leading-4'>
								{armTrackingStatus === 'ready'
									? 'Ambos brazos detectados.'
									: armTrackingStatus === 'partial'
										? 'Solo detecto un brazo. Coloca ambos dentro del encuadre.'
										: armTrackingStatus === 'searching'
											? 'Encuadra hombros, codos y muñecas.'
											: armTrackingStatus === 'camera-off'
												? 'Activa la cámara para rastrear los brazos.'
												: 'No detecto los brazos. Aleja la cámara y muestra hombros, codos y muñecas.'}
							</output>
						)}
						<label
							className='flex items-center justify-between gap-3 text-xs'
							htmlFor='tracking-hands'
						>
							<span>
								<span className='block font-medium'>Dedos</span>
								<span className='text-muted-foreground'>
									{handsEnabled
										? `${handsDetected} ${handsDetected === 1 ? 'mano' : 'manos'}${detectedHandSides.length ? ` · ${detectedHandSides.join(' y ')}` : ''} · 24 análisis/s`
										: '24 análisis por segundo'}
								</span>
							</span>
							<Switch
								id='tracking-hands'
								checked={handsEnabled}
								onCheckedChange={(value) => updateFeature('hands', value)}
							/>
						</label>
						{(optionalErrors.pose || optionalErrors.hands) && (
							<output className='block space-y-1 text-[11px] text-amber-600'>
								{optionalErrors.pose && <p>Modelo corporal: {optionalErrors.pose}</p>}
								{optionalErrors.hands && <p>Modelo de manos: {optionalErrors.hands}</p>}
							</output>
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
					<label className='block space-y-1 text-xs'>
						<span className='text-muted-foreground'>Dispositivo de micrófono</span>
						<select
							value={microphoneDeviceId}
							onChange={(event) => {
								const id = event.currentTarget.value;
								setMicrophoneDeviceId(id);
								if (microphoneActiveRef.current) void startMicrophone(id);
							}}
							className='min-h-9 w-full rounded-md border border-border bg-background px-2 text-xs'
						>
							<option value=''>Micrófono predeterminado</option>
							{mediaDevices
								.filter((device) => device.kind === 'audioinput')
								.map((device, index) => (
									<option key={device.deviceId} value={device.deviceId}>
										{device.label || `Micrófono ${index + 1}`}
									</option>
								))}
						</select>
					</label>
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
