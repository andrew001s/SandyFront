const MEDIAPIPE_VERSION = '1.2.3';
const MEDIAPIPE_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}`;
const MODEL_URL =
	'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let landmarker = null;

const clamp = (value, min = -1, max = 1) => Math.max(min, Math.min(max, value));

function readFace(result) {
	const landmarks = result.faceLandmarks?.[0];
	if (!landmarks) return null;

	const blendshapes = Object.fromEntries(
		(result.faceBlendshapes?.[0]?.categories ?? []).map(({ categoryName, score }) => [
			categoryName,
			score,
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
	const mouthOpen = clamp(blendshapes.jawOpen ?? 0, 0, 1);
	const smile = clamp(
		((blendshapes.mouthSmileLeft ?? 0) + (blendshapes.mouthSmileRight ?? 0)) / 2,
		0,
		1,
	);

	return {
		angleX: clamp(((nose.x - eyeMidX) / eyeWidth) * 2.1),
		angleY: clamp(((nose.y - eyeMidY) / faceHeight - 0.37) * 3.2),
		angleZ: clamp(eyeLineRoll / 0.48),
		eyeLOpen: 1 - clamp(blendshapes.eyeBlinkLeft ?? 0, 0, 1),
		eyeROpen: 1 - clamp(blendshapes.eyeBlinkRight ?? 0, 0, 1),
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
	};
}

self.onmessage = async ({ data }) => {
	if (data.type === 'init') {
		try {
			const { FilesetResolver, FaceLandmarker } = await import(
				`${MEDIAPIPE_BASE}/vision_bundle.mjs`
			);
			const fileset = await FilesetResolver.forVisionTasks(`${MEDIAPIPE_BASE}/wasm`, true);
			const options = {
				baseOptions: { modelAssetPath: MODEL_URL },
				runningMode: 'VIDEO',
				numFaces: 1,
				outputFaceBlendshapes: true,
			};
			try {
				landmarker = await FaceLandmarker.createFromOptions(fileset, {
					...options,
					baseOptions: { ...options.baseOptions, delegate: 'GPU' },
				});
			} catch {
				landmarker = await FaceLandmarker.createFromOptions(fileset, options);
			}
			self.postMessage({ type: 'ready' });
		} catch (error) {
			self.postMessage({
				type: 'error',
				message: error instanceof Error ? error.message : 'No se pudo iniciar el tracking facial.',
			});
		}
		return;
	}

	if (data.type !== 'frame' || !landmarker || !data.bitmap) return;
	try {
		const result = landmarker.detectForVideo(data.bitmap, data.timestamp);
		data.bitmap.close();
		self.postMessage({ type: 'result', frame: readFace(result) });
	} catch (error) {
		data.bitmap.close();
		self.postMessage({
			type: 'error',
			message: error instanceof Error ? error.message : 'Falló el análisis del fotograma.',
		});
	}
};
