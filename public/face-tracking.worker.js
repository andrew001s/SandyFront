const MEDIAPIPE_BASE = '/api/mediapipe';
const MEDIAPIPE_WASM_BASE = new URL('/api/mediapipe/wasm/', self.location.origin).href;

importScripts(`${MEDIAPIPE_BASE}/vision_bundle.js`);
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
const POSE_MODEL_URLS = {
	lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
	full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
};
const RATES_MS = { face: 1000 / 30, pose: 1000 / 15, hands: 1000 / 24 };

let api = null;
let fileset = null;
let landmarkers = { face: null, pose: null, hands: null };
let enabled = { face: true, pose: false, hands: false };
let poseModel = 'lite';
let lastRunAt = { face: 0, pose: 0, hands: 0 };
let lastInferenceMs = { face: 0, pose: 0, hands: 0 };
let delegate = 'CPU';
let queue = Promise.resolve();
let faceMeshConnections = [];
let faceMeshConnectionsSent = false;
const landmarkFilterState = Object.create(null);
let latestPoseForHandMatching = null;
let latestPoseTimestamp = Number.NEGATIVE_INFINITY;
let diagnosticsEnabled = false;
let diagnosticCounters = {
	faceMisses: 0,
	poseMisses: 0,
	handMisses: 0,
	handSideChanges: 0,
	lastHands: [],
};
let jitterSamples = Object.create(null);

const clamp = (value, min = -1, max = 1) => Math.max(min, Math.min(max, value));

function measureRecentRms(key, point, timestamp) {
	if (!point || (point.visibility ?? point.presence ?? 1) < 0.35) {
		delete jitterSamples[key];
		return null;
	}
	let samples = jitterSamples[key];
	if (!samples) {
		samples = [];
		jitterSamples[key] = samples;
	}
	samples.push({ x: point.x, y: point.y, timestamp });
	while (samples.length && timestamp - samples[0].timestamp > 1000) samples.shift();
	const measure = (windowSamples) => {
		const meanX = windowSamples.reduce((sum, sample) => sum + sample.x, 0) / windowSamples.length;
		const meanY = windowSamples.reduce((sum, sample) => sum + sample.y, 0) / windowSamples.length;
		const deviations = windowSamples.map((sample) =>
			Math.hypot(sample.x - meanX, sample.y - meanY),
		);
		return {
			rms: Math.sqrt(
				deviations.reduce((sum, deviation) => sum + deviation ** 2, 0) / deviations.length,
			),
			windowMs: windowSamples[windowSamples.length - 1].timestamp - windowSamples[0].timestamp,
		};
	};
	const recentHalfSecond = samples.filter((sample) => timestamp - sample.timestamp <= 500);
	if (
		recentHalfSecond.length >= 4 &&
		recentHalfSecond[recentHalfSecond.length - 1].timestamp - recentHalfSecond[0].timestamp >= 250
	)
		return measure(recentHalfSecond);
	if (samples.length >= 4 && samples[samples.length - 1].timestamp - samples[0].timestamp >= 350)
		return measure(samples);
	return null;
}

function filterLandmarks(key, landmarks, timestamp, imageScale = null, velocityBeta = 0.01) {
	let states = landmarkFilterState[key];
	if (!states) {
		states = [];
		landmarkFilterState[key] = states;
	}
	return landmarks.map((point, index) => {
		let state = states[index];
		if (!state) {
			state = {};
			states[index] = state;
		}
		const filtered = { ...point };
		const confidence = Math.min(point.visibility ?? 1, point.presence ?? 1);
		for (const axis of ['x', 'y', 'z']) {
			const scale = imageScale?.[axis] ?? 1;
			const value = point[axis] / scale;
			if (!Number.isFinite(value)) continue;
			const previous = state[axis];
			if (!previous || timestamp - previous.time > 300) {
				state[axis] = { value, raw: value, derivative: 0, time: timestamp };
				continue;
			}
			const delta = Math.max(1 / 240, (timestamp - previous.time) / 1000);
			const alpha = (cutoff) => 1 / (1 + 1 / (2 * Math.PI * cutoff * delta));
			const derivative = (value - previous.raw) / delta;
			const smoothDerivative = previous.derivative + alpha(1) * (derivative - previous.derivative);
			const minCutoff = 0.65 + 0.55 * confidence;
			const cutoff = minCutoff + velocityBeta * confidence * Math.abs(smoothDerivative);
			const nextValue = previous.value + alpha(cutoff) * (value - previous.value);
			filtered[axis] = nextValue * scale;
			state[axis] = { value: nextValue, raw: value, derivative: smoothDerivative, time: timestamp };
		}
		return filtered;
	});
}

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

function readLandmarks(landmarks) {
	return (landmarks ?? []).map((point) => ({
		x: point.x,
		y: point.y,
		z: point.z,
		...(point.visibility === undefined ? {} : { visibility: point.visibility }),
		...(point.presence === undefined ? {} : { presence: point.presence }),
	}));
}

function readImageLandmarks(landmarks, width, height) {
	return readLandmarks(landmarks).map((point) => ({
		...point,
		x: point.x * width,
		y: point.y * height,
		z: point.z * width,
	}));
}

function getFingerJointAnglesDegrees(landmarks, indices) {
	return indices.slice(1, -1).map((jointIndex, index) => {
		const previous = landmarks[indices[index]];
		const joint = landmarks[jointIndex];
		const next = landmarks[indices[index + 2]];
		if (!previous || !joint || !next) return null;
		const first = { x: joint.x - previous.x, y: joint.y - previous.y, z: joint.z - previous.z };
		const second = { x: next.x - joint.x, y: next.y - joint.y, z: next.z - joint.z };
		const firstLength = Math.hypot(first.x, first.y, first.z);
		const secondLength = Math.hypot(second.x, second.y, second.z);
		if (firstLength < 1e-6 || secondLength < 1e-6) return null;
		const cosine = clamp(
			(first.x * second.x + first.y * second.y + first.z * second.z) / (firstLength * secondLength),
			-1,
			1,
		);
		return (Math.acos(cosine) * 180) / Math.PI;
	});
}

function getFingerBends(hand) {
	const fingers = {
		thumb: [1, 2, 3, 4],
		index: [5, 6, 7, 8],
		middle: [9, 10, 11, 12],
		ring: [13, 14, 15, 16],
		little: [17, 18, 19, 20],
	};
	return Object.entries(fingers).map(([finger, indices]) => ({
		side: hand.side,
		finger,
		jointAnglesDegrees: getFingerJointAnglesDegrees(hand.landmarks, indices),
	}));
}

async function makeLandmarker(kind) {
	if (landmarkers[kind] || !enabled[kind]) return;
	const Task =
		api[{ face: 'FaceLandmarker', pose: 'PoseLandmarker', hands: 'HandLandmarker' }[kind]];
	// Face already owns the GPU delegate. Keep optional graphs on CPU so they do not
	// compete for WebGL contexts or exhaust the device's GPU resources.
	const taskDelegate = kind === 'face' ? delegate : 'CPU';
	const task = kind === 'pose' ? { ...TASKS.pose, url: POSE_MODEL_URLS[poseModel] } : TASKS[kind];
	const baseOptions = { modelAssetPath: task.url, delegate: taskDelegate };
	try {
		landmarkers[kind] = await Task.createFromOptions(fileset, {
			...task.options,
			baseOptions,
			runningMode: 'VIDEO',
		});
	} catch (error) {
		if (taskDelegate !== 'GPU') throw error;
		delegate = 'CPU';
		landmarkers[kind] = await Task.createFromOptions(fileset, {
			...task.options,
			baseOptions: { modelAssetPath: task.url, delegate: 'CPU' },
			runningMode: 'VIDEO',
		});
	}
}

async function configure(features) {
	const requestedPoseModel = features.poseModel === 'full' ? 'full' : 'lite';
	if (requestedPoseModel !== poseModel) {
		poseModel = requestedPoseModel;
		landmarkers.pose?.close();
		landmarkers.pose = null;
		lastRunAt.pose = 0;
		latestPoseForHandMatching = null;
		latestPoseTimestamp = Number.NEGATIVE_INFINITY;
		for (const key of Object.keys(landmarkFilterState)) {
			if (key.startsWith('pose-')) delete landmarkFilterState[key];
		}
	}
	if (!features.pose) {
		latestPoseForHandMatching = null;
		latestPoseTimestamp = Number.NEGATIVE_INFINITY;
		for (const key of Object.keys(landmarkFilterState)) {
			if (key.startsWith('pose-')) delete landmarkFilterState[key];
		}
	}
	if (!features.hands) {
		for (const key of Object.keys(landmarkFilterState)) {
			if (key.startsWith('hand-')) delete landmarkFilterState[key];
		}
	}
	enabled = {
		face: features.face !== false,
		pose: Boolean(features.pose),
		hands: Boolean(features.hands),
	};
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
			if (kind === 'face' && enabled.face) throw error;
			enabled[kind] = false;
			errors[kind] = error instanceof Error ? error.message : 'No se pudo cargar el módulo.';
		}
	}
	lastRunAt = { face: 0, pose: 0, hands: 0 };
	lastInferenceMs = { face: 0, pose: 0, hands: 0 };
	return {
		face: Boolean(enabled.face),
		pose: Boolean(enabled.pose),
		hands: Boolean(enabled.hands),
		poseModel,
		delegate,
		errors,
	};
}

async function initialize(features = {}) {
	const { FilesetResolver, FaceLandmarker, PoseLandmarker, HandLandmarker } = self.Vision;
	api = { FaceLandmarker, PoseLandmarker, HandLandmarker };
	faceMeshConnections = (FaceLandmarker.FACE_LANDMARKS_TESSELATION ?? []).map(({ start, end }) => [
		start,
		end,
	]);
	faceMeshConnectionsSent = false;
	fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_BASE);
	delegate = 'CPU';
	return configure({ ...features, face: features.face !== false });
}

async function processFrame(data) {
	if (!data.bitmap || !Object.values(landmarkers).some(Boolean)) return;
	const startedAt = performance.now();
	const timestamp = Number(data.timestamp);
	const frame = {
		source: 'mediapipe-camera',
		timestamp,
		inferenceMs: 0,
		poseModel,
		imageWidth: data.bitmap.width,
		imageHeight: data.bitmap.height,
	};
	const confidence = {};
	const observedFps = {};
	const diagnostics = {};
	const imageScale = { x: data.bitmap.width, y: data.bitmap.height, z: data.bitmap.width };
	try {
		for (const kind of ['face', 'pose', 'hands']) {
			const tracker = landmarkers[kind];
			if (!tracker || timestamp - lastRunAt[kind] < RATES_MS[kind]) continue;
			const previousRunAt = lastRunAt[kind];
			lastRunAt[kind] = timestamp;
			const inferenceStartedAt = performance.now();
			const result = tracker.detectForVideo(data.bitmap, timestamp);
			lastInferenceMs[kind] = performance.now() - inferenceStartedAt;
			if (previousRunAt > 0) observedFps[kind] = 1000 / (timestamp - previousRunAt);
			if (kind === 'face') {
				frame.face = readFace(result);
				const raw = readImageLandmarks(
					result.faceLandmarks?.[0],
					data.bitmap.width,
					data.bitmap.height,
				);
				frame.faceLandmarks = filterLandmarks('face-mesh', raw, timestamp, imageScale);
				if (!raw.length) diagnosticCounters.faceMisses += 1;
				if (diagnosticsEnabled) {
					diagnostics.face = {
						raw,
						filtered: frame.faceLandmarks,
						misses: diagnosticCounters.faceMisses,
						// Face mesh points do not provide reliable visibility scores. Treat presence
						// as a detection flag and log the landmark count separately.
						confidence: raw.length > 0 ? 1 : 0,
					};
				}
			}
			if (kind === 'pose') {
				const image = result.landmarks?.[0];
				const raw = readImageLandmarks(image, data.bitmap.width, data.bitmap.height);
				frame.pose = filterLandmarks('pose-image', raw, timestamp, imageScale, 0.01);
				latestPoseForHandMatching = frame.pose;
				latestPoseTimestamp = timestamp;
				frame.poseWorld = filterLandmarks(
					'pose-world',
					readLandmarks(result.worldLandmarks?.[0]),
					timestamp,
				);
				confidence.pose = image?.length
					? image.reduce((sum, point) => sum + (point.visibility ?? point.presence ?? 1), 0) /
						image.length
					: 0;
				if (!raw.length) diagnosticCounters.poseMisses += 1;
				if (diagnosticsEnabled) {
					diagnostics.pose = {
						raw,
						filtered: frame.pose,
						misses: diagnosticCounters.poseMisses,
						confidence: confidence.pose,
						jitterRms: {
							shoulderLeft: measureRecentRms('pose-shoulder-left', raw[11], timestamp),
							elbowLeft: measureRecentRms('pose-elbow-left', raw[13], timestamp),
							wristLeft: measureRecentRms('pose-wrist-left', raw[15], timestamp),
							shoulderRight: measureRecentRms('pose-shoulder-right', raw[12], timestamp),
							elbowRight: measureRecentRms('pose-elbow-right', raw[14], timestamp),
							wristRight: measureRecentRms('pose-wrist-right', raw[16], timestamp),
						},
					};
				}
			}
			if (kind === 'hands') {
				const poseForMatching = data.poseLandmarks?.length
					? data.poseLandmarks
					: frame.pose?.length
						? frame.pose
						: timestamp - latestPoseTimestamp <= 120
							? latestPoseForHandMatching
							: null;
				const poseMatchRadius = Math.hypot(data.bitmap.width, data.bitmap.height) * 0.12;
				const rawHands = (result.landmarks ?? []).map((hand, index) => {
					// Use the nearby pose wrist first so hand joints follow the same arm as the rig.
					const detectedSide = result.handedness?.[index]?.[0]?.categoryName?.toLowerCase();
					const otherDetectedSide =
						result.handedness?.[index === 0 ? 1 : 0]?.[0]?.categoryName?.toLowerCase();
					const handConfidence = result.handedness?.[index]?.[0]?.score ?? 0;
					const landmarks = readImageLandmarks(hand, data.bitmap.width, data.bitmap.height);
					const wrist = landmarks[0];
					const leftWrist = poseForMatching?.[15];
					const rightWrist = poseForMatching?.[16];
					const hasPoseWrists =
						wrist &&
						leftWrist &&
						rightWrist &&
						(leftWrist.visibility ?? leftWrist.presence ?? 1) >= 0.35 &&
						(rightWrist.visibility ?? rightWrist.presence ?? 1) >= 0.35;
					const distanceTo = (point) => Math.hypot(wrist.x - point.x, wrist.y - point.y);
					const poseWristDistances = wrist
						? [
								{ side: 'left', point: leftWrist },
								{ side: 'right', point: rightWrist },
							]
								.filter(({ point }) => point && (point.visibility ?? point.presence ?? 1) >= 0.35)
								.map(({ side, point }) => ({ side, distance: distanceTo(point) }))
								.sort((a, b) => a.distance - b.distance)
						: [];
					const nearestPoseWrist = poseWristDistances[0];
					const poseSide =
						nearestPoseWrist &&
						nearestPoseWrist.distance < poseMatchRadius &&
						(poseWristDistances.length === 1 ||
							poseWristDistances[1].distance - nearestPoseWrist.distance > poseMatchRadius * 0.12)
							? nearestPoseWrist.side
							: null;
					const duplicateSideLabels =
						(result.landmarks?.length ?? 0) === 2 && detectedSide === otherDetectedSide;
					const validDetectedSide = detectedSide === 'left' || detectedSide === 'right';
					const handednessReliable =
						validDetectedSide && !duplicateSideLabels && handConfidence >= 0.85;
					const side =
						(poseSide && handednessReliable && poseSide !== detectedSide
							? detectedSide
							: poseSide) ??
						(duplicateSideLabels
							? hasPoseWrists
								? distanceTo(leftWrist) <= distanceTo(rightWrist)
									? 'left'
									: 'right'
								: index === 0
									? 'left'
									: 'right'
							: detectedSide === 'left' || detectedSide === 'right'
								? detectedSide
								: hasPoseWrists
									? distanceTo(leftWrist) <= distanceTo(rightWrist)
										? 'left'
										: 'right'
									: 'left');
					return {
						detectedSide: validDetectedSide ? detectedSide : null,
						poseSide,
						side,
						handednessReliable,
						handednessConfidence: handConfidence,
						poseMatched: poseSide === side,
						landmarks,
					};
				});
				const matchedPreviousHands = new Set();
				for (const hand of rawHands) {
					const wrist = hand.landmarks[0];
					if (!wrist) continue;
					let nearestIndex = -1;
					let nearestDistance = Number.POSITIVE_INFINITY;
					for (const [index, previous] of diagnosticCounters.lastHands.entries()) {
						if (matchedPreviousHands.has(index) || timestamp - previous.timestamp > 300) continue;
						const distance = Math.hypot(wrist.x - previous.x, wrist.y - previous.y);
						if (distance < nearestDistance) {
							nearestDistance = distance;
							nearestIndex = index;
						}
					}
					const previous = diagnosticCounters.lastHands[nearestIndex];
					if (previous && nearestDistance < poseMatchRadius) {
						matchedPreviousHands.add(nearestIndex);
						if (previous.side !== hand.side) {
							// Handedness labels can flicker when hands rotate or cross. Keep the
							// side attached to the nearby wrist so the rig/filter does not swap hands.
							diagnosticCounters.handSideChanges += 1;
							if (!hand.poseMatched && !hand.handednessReliable) hand.side = previous.side;
						}
					}
				}
				diagnosticCounters.lastHands = rawHands.flatMap((hand) => {
					const wrist = hand.landmarks[0];
					return wrist ? [{ x: wrist.x, y: wrist.y, side: hand.side, timestamp }] : [];
				});
				frame.hands = rawHands.map((hand) => ({
					side: hand.side,
					handednessConfidence: hand.handednessConfidence,
					landmarks: filterLandmarks(`hand-${hand.side}`, hand.landmarks, timestamp, imageScale),
				}));
				const scores = (result.handedness ?? []).flatMap((hand) =>
					hand.map((category) => category.score ?? 0),
				);
				confidence.hands = scores.length
					? scores.reduce((sum, score) => sum + score, 0) / scores.length
					: 0;
				if (!rawHands.length) diagnosticCounters.handMisses += 1;
				if (diagnosticsEnabled) {
					diagnostics.hands = {
						raw: rawHands.map(({ landmarks }) => landmarks),
						filtered: frame.hands,
						misses: diagnosticCounters.handMisses,
						sideChanges: diagnosticCounters.handSideChanges,
						confidence: confidence.hands,
						assignments: rawHands.map((hand) => ({
							detectedSide: hand.detectedSide,
							poseSide: hand.poseSide,
							side: hand.side,
							handednessReliable: hand.handednessReliable,
							poseMatched: hand.poseMatched,
							handednessConfidence: hand.handednessConfidence,
							wrist: hand.landmarks[0] ? { x: hand.landmarks[0].x, y: hand.landmarks[0].y } : null,
						})),
						jitterRms: Object.fromEntries(
							rawHands.flatMap((hand) => {
								const handJoints = [
									['wrist', 0],
									['thumbTip', 4],
									['indexTip', 8],
									['middleTip', 12],
									['ringTip', 16],
									['littleTip', 20],
								];
								const prefix = `hand-${hand.side}`;
								return handJoints.map(([joint, landmarkIndex]) => [
									`${hand.side}-${joint}`,
									measureRecentRms(
										`${prefix}-${joint}`,
										hand.landmarks[landmarkIndex]
											? {
													x: hand.landmarks[landmarkIndex].x,
													y: hand.landmarks[landmarkIndex].y,
												}
											: null,
										timestamp,
									),
								]);
							}),
						),
						fingerBends: rawHands.flatMap(getFingerBends),
					};
				}
			}
		}
		if (!faceMeshConnectionsSent) {
			frame.faceMeshConnections = faceMeshConnections;
			faceMeshConnectionsSent = true;
		}
		frame.performance = {
			faceFps: observedFps.face,
			poseFps: observedFps.pose,
			handsFps: observedFps.hands,
			faceInferenceMs: lastInferenceMs.face,
			poseInferenceMs: lastInferenceMs.pose,
			handsInferenceMs: lastInferenceMs.hands,
		};
		if (diagnosticsEnabled) frame.diagnostics = diagnostics;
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
				self.postMessage({ type: 'configured', features, revision: data.revision });
			} else if (data.type === 'diagnostics') {
				diagnosticsEnabled = Boolean(data.enabled);
				diagnosticCounters = {
					faceMisses: 0,
					poseMisses: 0,
					handMisses: 0,
					handSideChanges: 0,
					lastHands: [],
				};
				jitterSamples = Object.create(null);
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
			console.error('[MediaPipe worker]', error);
			self.postMessage({
				type: 'error',
				message: error instanceof Error ? error.message : 'Falló el motor local de tracking.',
			});
		});
};
