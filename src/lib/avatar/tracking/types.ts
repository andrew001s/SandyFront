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
	landmarks: TrackingLandmark[];
}

/** Device-local result shared by tracker sources and avatar adapters. */
export interface TrackingFrame {
	source: TrackingSourceId;
	timestamp: number;
	inferenceMs: number;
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
	process(bitmap: ImageBitmap, timestamp: number): boolean;
	stop(): Promise<void>;
}

export interface TrackingSourceStatus {
	type: 'ready' | 'configured' | 'error';
	features?: TrackingFeatures & { delegate?: string; errors?: Record<string, string> };
	message?: string;
}
