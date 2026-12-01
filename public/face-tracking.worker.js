const MEDIAPIPE_VERSION = '1.2.3';
const MEDIAPIPE_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}`;
const TASKS = {
	face: {
		url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
		options: { outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true },
	},
	pose: {
		url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
		options: { outputSegmentationMasks: false },
	},
	hands: {
		url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
		options: { numHands: 2 },
	},
};
const RATES_MS = { face: 1000 / 30, pose: 1000 / 15, hands: 1000 / 24 };

let api = null;
let fileset = null;
let landmarkers = { face: null, pose: null, hands: null };
let enabled = { face: true, pose: false, hands: false };
let lastRunAt = { face: 0, pose: 0, hands: 0 };
let delegate = 'CPU';
let queue = Promise.resolve();

const clamp = (value, min = -1, max = 1) => Math.max(min, Math.min(max, value));

function matrixToRotation(matrixValue) {
	const matrix = matrixValue?.getFloatArray?.() ?? matrixValue?.data ?? matrixValue ?? null;
	if (!matrix || matrix.length < 16) return null;
	// MediaPipe returns a column-major 4x4 transform; extract YXZ Euler angles.
	const pitch = Math.asin(clamp(-matrix[9]));
	const cosPitch = Math.cos(pitch);
	const yaw = Math.atan2(matrix[8], matrix[10]);
	const roll = Math.atan2(matrix[1], matrix[5]);
	if (![pitch, yaw, roll].every(Number.isFinite) || Math.abs(cosPitch) < 0.01) return null;
	return { pitch, yaw, roll };
}

function readFace(result) {
	const landmarks = result.faceLandmarks?.[0];
	if (!landmarks) return null;
	const blendshapes = Object.fromEntries(
		(result.faceBlendshapes?.[0]?.categories ?? []).map(({ categoryName, score }) => [
			categoryName,
			clamp(score, 0, 1),
		]),
	);
	const leftEye = landmarks[33];
	const rightEye = landmarks[263];
	const nose = landmarks[1];
	const chin = landmarks[152];
	if (!leftEye || !rightEye || !nose || !chin) return null;
	const eyeWidth = Math.max(0.001, Math.abs(rightEye.x - leftEye.x));
	const eyeMidX = (leftEye.x + rightEye.x) / 2;
	const eyeMidY = (leftEye.y + rightEye.y) / 2;
	const faceHeight = Math.max(0.001, chin.y - eyeMidY);
	const eyeLineRoll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
	const eyeLookX =
		(blendshapes.eyeLookOutLeft ?? 0) +
		(blendshapes.eyeLookInRight ?? 0) -
		(blendshapes.eyeLookInLeft ?? 0) -
		(blendshapes.eyeLookOutRight ?? 0);
	const eyeLookY =
		(blendshapes.eyeLookDownLeft ?? 0) +
		(blendshapes.eyeLookDownRight ?? 0) -
		(blendshapes.eyeLookUpLeft ?? 0) -
		(blendshapes.eyeLookUpRight ?? 0);
	const smile = clamp(
		((blendshapes.mouthSmileLeft ?? 0) + (blendshapes.mouthSmileRight ?? 0)) / 2,
		0,
		1,
	);
	const mouthOpen = clamp(blendshapes.jawOpen ?? 0, 0, 1);
	return {
		angleX: clamp(((nose.x - eyeMidX) / eyeWidth) * 2.1),
		angleY: clamp(((nose.y - eyeMidY) / faceHeight - 0.37) * 3.2),
		angleZ: clamp(eyeLineRoll / 0.48),
		eyeLOpen: 1 - (blendshapes.eyeBlinkLeft ?? 0),
		eyeROpen: 1 - (blendshapes.eyeBlinkRight ?? 0),
		eyeBallX: clamp(eyeLookX + (eyeMidX - 0.5) * 0.7),
		eyeBallY: clamp(eyeLookY),
		browLY: clamp(
			(blendshapes.browInnerUp ?? 0) +
				(blendshapes.browOuterUpLeft ?? 0) -
				(blendshapes.browDownLeft ?? 0),
		),
		browRY: clamp(
			(blendshapes.browInnerUp ?? 0) +
				(blendshapes.browOuterUpRight ?? 0) -
				(blendshapes.browDownRight ?? 0),
		),
		smile,
		mouthOpen,
		vowel: clamp(
			(blendshapes.mouthStretchLeft ?? 0) +
				(blendshapes.mouthStretchRight ?? 0) -
				(blendshapes.mouthPucker ?? 0),
		),
		headRotation: matrixToRotation(result.facialTransformationMatrixes?.[0]),
		blendshapes,
	};
}

function readLandmarks(landmarks, visibility = null) {
	return (landmarks ?? []).map((point, index) => ({
		x: point.x,
		y: point.y,
		z: point.z,
		...(visibility?.[index] === undefined ? {} : { visibility: visibility[index] }),
	}));
}

async function makeLandmarker(kind) {
	if (landmarkers[kind] || !enabled[kind]) return;
	const Task =
		api[{ face: 'FaceLandmarker', pose: 'PoseLandmarker', hands: 'HandLandmarker' }[kind]];
	const baseOptions = { modelAssetPath: TASKS[kind].url, delegate };
	try {
		landmarkers[kind] = await Task.createFromOptions(fileset, {
			...TASKS[kind].options,
			baseOptions,
			runningMode: 'VIDEO',
		});
	} catch (error) {
		if (delegate !== 'GPU') throw error;
		delegate = 'CPU';
		landmarkers[kind] = await Task.createFromOptions(fileset, {
			...TASKS[kind].options,
			baseOptions: { modelAssetPath: TASKS[kind].url, delegate: 'CPU' },
			runningMode: 'VIDEO',
		});
	}
}

async function configure(features) {
	enabled = { face: true, pose: Boolean(features.pose), hands: Boolean(features.hands) };
	const errors = {};
	for (const kind of Object.keys(enabled)) {
		if (!enabled[kind] && landmarkers[kind]) {
			landmarkers[kind].close();
			landmarkers[kind] = null;
		}
	}
	for (const kind of Object.keys(enabled)) {
		try {
			await makeLandmarker(kind);
		} catch (error) {
			if (kind === 'face') throw error;
			enabled[kind] = false;
			errors[kind] = error instanceof Error ? error.message : 'No se pudo cargar el módulo.';
		}
	}
	lastRunAt = { face: 0, pose: 0, hands: 0 };
	return {
		face: true,
		pose: Boolean(enabled.pose),
		hands: Boolean(enabled.hands),
		delegate,
		errors,
	};
}

async function initialize(features = {}) {
	const { FilesetResolver, FaceLandmarker, PoseLandmarker, HandLandmarker } = await import(
		`${MEDIAPIPE_BASE}/vision_bundle.mjs`
	);
	api = { FaceLandmarker, PoseLandmarker, HandLandmarker };
	fileset = await FilesetResolver.forVisionTasks(`${MEDIAPIPE_BASE}/wasm`, true);
	try {
		delegate = 'GPU';
		await makeLandmarker('face');
	} catch {
		delegate = 'CPU';
		landmarkers.face = null;
		await makeLandmarker('face');
	}
	return configure(features);
}

async function processFrame(data) {
	if (!landmarkers.face || !data.bitmap) return;
	const startedAt = performance.now();
	const timestamp = Number(data.timestamp);
	const frame = { source: 'mediapipe-camera', timestamp, inferenceMs: 0 };
	const confidence = {};
	try {
		for (const kind of ['face', 'pose', 'hands']) {
			const tracker = landmarkers[kind];
			if (!tracker || timestamp - lastRunAt[kind] < RATES_MS[kind]) continue;
			lastRunAt[kind] = timestamp;
			const result = tracker.detectForVideo(data.bitmap, timestamp);
			if (kind === 'face') frame.face = readFace(result);
			if (kind === 'pose') {
				const image = result.landmarks?.[0];
				frame.pose = readLandmarks(image);
				confidence.pose = image?.length
					? image.reduce((sum, point) => sum + (point.visibility ?? 1), 0) / image.length
					: 0;
			}
			if (kind === 'hands') {
				frame.hands = (result.landmarks ?? []).map((hand, index) => ({
					side:
						result.handedness?.[index]?.[0]?.categoryName?.toLowerCase() === 'left'
							? 'left'
							: 'right',
					landmarks: readLandmarks(hand),
				}));
				const scores = (result.handedness ?? []).flatMap((hand) =>
					hand.map((category) => category.score ?? 0),
				);
				confidence.hands = scores.length
					? scores.reduce((sum, score) => sum + score, 0) / scores.length
					: 0;
			}
		}
		if (Object.keys(confidence).length) frame.confidence = confidence;
		frame.inferenceMs = performance.now() - startedAt;
		self.postMessage({ type: 'result', frame });
	} finally {
		data.bitmap.close();
	}
}

self.onmessage = ({ data }) => {
	queue = queue
		.then(async () => {
			if (data.type === 'init') {
				const features = await initialize(data.features);
				self.postMessage({ type: 'ready', features });
			} else if (data.type === 'configure') {
				const features = await configure(data.features ?? {});
				self.postMessage({ type: 'configured', features });
			} else if (data.type === 'frame') {
				await processFrame(data);
			} else if (data.type === 'dispose') {
				for (const tracker of Object.values(landmarkers)) tracker?.close();
				landmarkers = { face: null, pose: null, hands: null };
				self.close();
			}
		})
		.catch((error) => {
			if (data.bitmap) data.bitmap.close();
			self.postMessage({
				type: 'error',
				message: error instanceof Error ? error.message : 'Falló el motor local de tracking.',
			});
		});
};
