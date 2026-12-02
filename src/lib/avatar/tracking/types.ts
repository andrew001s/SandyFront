import type { Avatar2dFaceTracking } from '@/lib/avatar2d/types';

export type TrackingSourceId = 'mediapipe-camera' | 'openseeface-bridge' | 'meowface-bridge';

export interface TrackingLandmark {
	x: number;
	y: number;
	z: number;
	visibility?: number;
	presence?: number;
}

export interface TrackingHand {
	side: 'left' | 'right';
	handednessConfidence?: number;
	landmarks: TrackingLandmark[];
}

export interface TrackingPerformance {
	faceFps?: number;
	poseFps?: number;
	handsFps?: number;
	faceInferenceMs?: number;
	poseInferenceMs?: number;
	handsInferenceMs?: number;
}

export interface TrackingDiagnosticModule {
	raw: TrackingLandmark[];
	filtered: TrackingLandmark[];
	misses: number;
	confidence: number;
	jitterRms: Record<string, TrackingVariationMeasurement | null>;
}

export interface TrackingVariationMeasurement {
	rms: number;
	windowMs: number;
}

export interface TrackingFingerBend {
	side: 'left' | 'right';
	finger: 'thumb' | 'index' | 'middle' | 'ring' | 'little';
	jointAnglesDegrees: Array<number | null>;
}

export interface TrackingDiagnostics {
	face?: TrackingDiagnosticModule;
	pose?: TrackingDiagnosticModule;
	hands?: {
		raw: TrackingLandmark[][];
		filtered: TrackingHand[];
		misses: number;
		sideChanges: number;
		confidence: number;
		assignments?: Array<{
			detectedSide: 'left' | 'right' | null;
			poseSide: 'left' | 'right' | null;
			side: 'left' | 'right';
			handednessReliable: boolean;
			poseMatched: boolean;
			handednessConfidence: number;
			wrist: { x: number; y: number } | null;
		}>;
		jitterRms: Record<string, TrackingVariationMeasurement | null>;
		fingerBends?: TrackingFingerBend[];
	};
}

/** Device-local result shared by tracker sources and avatar adapters. */
export interface TrackingFrame {
	source: TrackingSourceId;
	timestamp: number;
	inferenceMs: number;
	poseModel?: 'lite' | 'full';
	performance?: TrackingPerformance;
	diagnostics?: TrackingDiagnostics;
	confidence?: {
		pose?: number;
		hands?: number;
	};
	imageWidth?: number;
	imageHeight?: number;
	face?: Avatar2dFaceTracking | null;
	faceLandmarks?: TrackingLandmark[] | null;
	faceMeshConnections?: Array<[number, number]>;
	pose?: TrackingLandmark[] | null;
	poseWorld?: TrackingLandmark[] | null;
	hands?: TrackingHand[] | null;
}

export interface TrackingFeatures {
	face: boolean;
	pose: boolean;
	hands: boolean;
	poseModel?: 'lite' | 'full';
}

export interface TrackingSourceAdapter {
	readonly id: TrackingSourceId;
	readonly label: string;
	readonly available: boolean;
	readonly ready: boolean;
	start(
		onFrame: (frame: TrackingFrame) => void,
		onStatus: (status: TrackingSourceStatus) => void,
		features: TrackingFeatures,
	): Promise<void>;
	setFeatures(features: TrackingFeatures): void;
	setDiagnostics?(enabled: boolean): void;
	process(bitmap: ImageBitmap, timestamp: number): boolean;
	stop(): Promise<void>;
}

export interface TrackingSourceStatus {
	type: 'ready' | 'configured' | 'error';
	features?: TrackingFeatures & { delegate?: string; errors?: Record<string, string> };
	message?: string;
}
