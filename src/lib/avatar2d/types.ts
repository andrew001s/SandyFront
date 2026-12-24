export type Avatar2dMode = 'pngtuber' | 'live2d';
export type Avatar2dModelFormat = 'live2d' | 'livliv';

export type PngTuberSpriteKey = 'idle' | 'speaking' | 'blink' | 'speakingBlink';

export interface PngTuberEmotion {
	id: string;
	label: string;
	idle: string;
	speaking?: string;
	blink?: string;
}

export interface PngTuberPhysics {
	bounceAmount: number; // 0 a 30 px
	bounceSpeed: number; // 100 a 400 ms
	breathing: boolean; // movimiento suave idle
	blinkInterval: number; // 2500 a 6000 ms
}

export interface Avatar2dTransform {
	x: number;
	y: number;
	scale: number;
	rotation: number;
}

export interface Avatar2dFaceTracking {
	angleX: number;
	angleY: number;
	angleZ: number;
	eyeLOpen: number;
	eyeROpen: number;
	eyeBallX: number;
	eyeBallY: number;
	browLY: number;
	browRY: number;
	smile: number;
	mouthOpen: number;
	vowel: number;
	/** MediaPipe facial transformation matrix rotation, in radians. */
	headRotation?: { pitch: number; yaw: number; roll: number };
	/** Original MediaPipe blendshape channels, normalized to [0, 1]. */
	blendshapes?: Record<string, number>;
	/** Enables automatic facial emotion mapping, separate from head and mouth tracking. */
	expressionRecognitionEnabled?: boolean;
}

export interface PngTuberConfig {
	sprites: Record<PngTuberSpriteKey, string>;
	activeEmotion: string;
	emotions: PngTuberEmotion[];
	physics: PngTuberPhysics;
	transform: Avatar2dTransform;
}

export interface Live2dConfig {
	modelFormat?: Avatar2dModelFormat;
	modelUrl: string | null;
	modelName?: string;
	transform: Avatar2dTransform;
	eyeTracking: boolean;
	autoBlink: boolean;
	breath: boolean;
	activeExpression?: string | null;
	activeExpressions?: string[];
	expressionIntensities?: Record<string, number>;
}

export interface Avatar2dState {
	mode: Avatar2dMode;
	pngtuber: PngTuberConfig;
	live2d: Live2dConfig;
}

export type Avatar2dActiveTool =
	| 'expressions'
	| 'emotions'
	| 'lipsync'
	| 'background'
	| 'settings'
	| 'model'
	| null;

export type Avatar2dSyncMessage =
	| { type: 'speaking'; speaking: boolean }
	| { type: 'emotion'; emotion: string }
	| { type: 'emotions'; emotions: PngTuberEmotion[] }
	| { type: 'mode'; mode: Avatar2dMode }
	| { type: 'transform'; transform: Avatar2dTransform; target: Avatar2dMode }
	| { type: 'physics'; physics: PngTuberPhysics }
	| { type: 'sprites'; sprites: Record<PngTuberSpriteKey, string> }
	| { type: 'live2dModel'; modelUrl: string | null; modelName?: string }
	| { type: 'livlivModel'; modelName: string | null }
	| { type: 'live2dExpression'; expression: string | null; expressions?: string[] }
	| { type: 'live2dExpressionIntensities'; intensities: Record<string, number> }
	| { type: 'mouth'; mouthOpenY: number; mouthForm: number }
	| { type: 'faceTracking'; frame: Avatar2dFaceTracking | null }
	| { type: 'eyeTracking'; enabled: boolean }
	| { type: 'requestState' }
	| {
			type: 'assetTransferStart';
			transferId: string;
			totalChunks: number;
			meta: Record<string, unknown>;
	  }
	| { type: 'assetTransferChunk'; transferId: string; index: number; data: string }
	| { type: 'assetTransferEnd'; transferId: string }
	| { type: 'fullState'; state: Avatar2dState };
