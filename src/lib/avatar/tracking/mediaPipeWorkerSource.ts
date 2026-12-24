import type {
	TrackingFeatures,
	TrackingFrame,
	TrackingLandmark,
	TrackingSourceAdapter,
	TrackingSourceStatus,
} from './types';

type WorkerRole = 'face' | 'pose' | 'hands';
type WorkerFeatures = NonNullable<TrackingSourceStatus['features']>;
type WorkerMessage =
	| { type: 'ready'; features: WorkerFeatures }
	| { type: 'configured'; features: WorkerFeatures; revision: number }
	| { type: 'result'; frame: TrackingFrame }
	| { type: 'error'; message: string };

/** Runs face, pose, and hand graphs independently so inference queues do not block each other. */
export class MediaPipeWorkerSource implements TrackingSourceAdapter {
	public readonly id = 'mediapipe-camera' as const;
	public readonly label = 'Cámara del dispositivo';
	public readonly available = true;
	private workers: Partial<Record<WorkerRole, Worker>> = {};
	private onFrame: ((frame: TrackingFrame) => void) | null = null;
	private onStatus: ((status: TrackingSourceStatus) => void) | null = null;
	private workerFeatures: Partial<Record<WorkerRole, WorkerFeatures>> = {};
	private latestFrames: Partial<Record<WorkerRole, TrackingFrame>> = {};
	private readyRoles = new Set<WorkerRole>();
	private configuredRoles = new Set<WorkerRole>();
	private activeFeatures: TrackingFeatures = { face: true, pose: false, hands: false };
	private latestPoseLandmarks: TrackingLandmark[] | null = null;
	private latestPoseTimestamp = Number.NEGATIVE_INFINITY;
	private pending: Record<WorkerRole, boolean> = {
		face: false,
		pose: false,
		hands: false,
	};
	private configureRevision = 0;
	private generation = 0;
	private readyPromise: Promise<void> | null = null;
	private resolveReady: (() => void) | null = null;
	private rejectReady: ((error: Error) => void) | null = null;

	public get ready(): boolean {
		return Boolean(
			this.workers.face && this.workers.pose && this.workers.hands && this.readyRoles.size === 3,
		);
	}

	public async start(
		onFrame: (frame: TrackingFrame) => void,
		onStatus: (status: TrackingSourceStatus) => void,
		features: TrackingFeatures,
	): Promise<void> {
		if (this.workers.face) return this.readyPromise ?? Promise.resolve();
		this.onFrame = onFrame;
		this.onStatus = onStatus;
		this.activeFeatures = { ...features, face: true };
		this.configuredRoles.clear();
		this.readyRoles.clear();
		this.readyPromise = new Promise<void>((resolve, reject) => {
			this.resolveReady = resolve;
			this.rejectReady = reject;
		});

		for (const role of ['face', 'pose', 'hands'] as const) {
			const worker = new Worker('/face-tracking.worker.js');
			this.workers[role] = worker;
			worker.onmessage = (event: MessageEvent<WorkerMessage>) =>
				this.handleMessage(role, event.data);
			worker.onerror = (event) =>
				this.fail(new Error(event.message || 'No se pudo iniciar el motor local de tracking.'));
			worker.postMessage({
				type: 'init',
				features: this.featuresForRole(role, features),
			});
		}
		return this.readyPromise;
	}

	public setFeatures(features: TrackingFeatures): void {
		this.activeFeatures = { ...features, face: true };
		this.configuredRoles.clear();
		this.configureRevision += 1;
		for (const role of ['face', 'pose', 'hands'] as const) {
			this.workers[role]?.postMessage({
				type: 'configure',
				features: this.featuresForRole(role, features),
				revision: this.configureRevision,
			});
		}
	}

	public setDiagnostics(enabled: boolean): void {
		for (const worker of Object.values(this.workers)) {
			worker?.postMessage({ type: 'diagnostics', enabled });
		}
	}

	public process(bitmap: ImageBitmap, timestamp: number): boolean {
		if (!this.ready) return false;
		const roles = (['face', 'pose', 'hands'] as const).filter(
			(role) => this.activeFeatures[role] && !this.pending[role],
		);
		if (roles.length === 0) return false;
		const generation = this.generation;
		const revision = this.configureRevision;
		const send = (role: WorkerRole, worker: Worker, frameBitmap: ImageBitmap) => {
			try {
				worker.postMessage(
					{
						type: 'frame',
						bitmap: frameBitmap,
						timestamp,
						...(role === 'hands' && timestamp - this.latestPoseTimestamp <= 120
							? { poseLandmarks: this.latestPoseLandmarks }
							: {}),
					},
					[frameBitmap],
				);
			} catch {
				this.pending[role] = false;
				frameBitmap.close();
			}
		};
		for (const role of roles) this.pending[role] = true;
		if (roles.length === 1) {
			const role = roles[0];
			const worker = this.workers[role];
			if (worker) send(role, worker, bitmap);
			else {
				this.pending[role] = false;
				bitmap.close();
			}
			return true;
		}

		void Promise.allSettled(roles.slice(1).map(() => createImageBitmap(bitmap)))
			.then((settledCopies) => {
				const copies = settledCopies.flatMap((result) =>
					result.status === 'fulfilled' ? [result.value] : [],
				);
				if (copies.length !== roles.length - 1) {
					for (const copy of copies) copy.close();
					for (const role of roles) this.pending[role] = false;
					if (generation === this.generation && revision === this.configureRevision) {
						const role = roles[0];
						const worker = this.workers[role];
						if (worker) {
							this.pending[role] = true;
							send(role, worker, bitmap);
							return;
						}
					}
					bitmap.close();
					return;
				}
				if (generation !== this.generation || revision !== this.configureRevision) {
					for (const role of roles) this.pending[role] = false;
					bitmap.close();
					for (const copy of copies) copy.close();
					return;
				}
				const frameBitmaps = [bitmap, ...copies];
				for (const [index, role] of roles.entries()) {
					const frameBitmap = frameBitmaps[index];
					const worker = this.workers[role];
					if (worker && frameBitmap) send(role, worker, frameBitmap);
					else {
						this.pending[role] = false;
						frameBitmap?.close();
					}
				}
			})
			.catch(() => {
				for (const role of roles) this.pending[role] = false;
				bitmap.close();
			});
		return true;
	}

	public async stop(): Promise<void> {
		this.generation += 1;
		this.resolveReady?.();
		this.readyRoles.clear();
		this.configuredRoles.clear();
		this.latestFrames = {};
		this.latestPoseLandmarks = null;
		this.latestPoseTimestamp = Number.NEGATIVE_INFINITY;
		this.workerFeatures = {};
		this.pending = { face: false, pose: false, hands: false };
		for (const worker of Object.values(this.workers)) worker?.terminate();
		this.workers = {};
		this.onFrame = null;
		this.onStatus = null;
		this.readyPromise = null;
		this.resolveReady = null;
		this.rejectReady = null;
	}

	private featuresForRole(role: WorkerRole, features: TrackingFeatures): TrackingFeatures {
		if (role === 'face')
			return { face: true, pose: false, hands: false, poseModel: features.poseModel };
		if (role === 'pose')
			return { face: false, pose: features.pose, hands: false, poseModel: features.poseModel };
		return { face: false, pose: false, hands: features.hands, poseModel: features.poseModel };
	}

	private handleMessage(role: WorkerRole, message: WorkerMessage): void {
		if (message.type === 'ready' || message.type === 'configured') {
			this.workerFeatures[role] = message.features;
			if (message.type === 'ready') {
				this.readyRoles.add(role);
				if (this.readyRoles.size === 3) {
					this.onStatus?.({ type: 'ready', features: this.combineFeatures() });
					this.resolveReady?.();
					this.resolveReady = null;
					this.rejectReady = null;
				}
			} else if (message.revision === this.configureRevision) {
				this.configuredRoles.add(role);
				if (this.configuredRoles.size === 3) {
					this.onStatus?.({ type: 'configured', features: this.combineFeatures() });
				}
			}
			return;
		}
		if (message.type === 'error') {
			this.fail(new Error(message.message));
			return;
		}

		this.pending[role] = false;
		const previous = this.latestFrames[role];
		this.latestFrames[role] = {
			...previous,
			...message.frame,
			performance: {
				faceFps: message.frame.performance?.faceFps ?? previous?.performance?.faceFps,
				poseFps: message.frame.performance?.poseFps ?? previous?.performance?.poseFps,
				handsFps: message.frame.performance?.handsFps ?? previous?.performance?.handsFps,
				faceInferenceMs:
					message.frame.performance?.faceInferenceMs ?? previous?.performance?.faceInferenceMs,
				poseInferenceMs:
					message.frame.performance?.poseInferenceMs ?? previous?.performance?.poseInferenceMs,
				handsInferenceMs:
					message.frame.performance?.handsInferenceMs ?? previous?.performance?.handsInferenceMs,
			},
			confidence: { ...previous?.confidence, ...message.frame.confidence },
			diagnostics: { ...previous?.diagnostics, ...message.frame.diagnostics },
		};
		if (role === 'pose' && message.frame.pose?.length) {
			this.latestPoseLandmarks = message.frame.pose;
			this.latestPoseTimestamp = message.frame.timestamp;
		}
		this.emitMergedFrame(role, message.frame);
	}

	private combineFeatures(): WorkerFeatures {
		const face = this.workerFeatures.face;
		const pose = this.workerFeatures.pose;
		const hands = this.workerFeatures.hands;
		return {
			face: Boolean(face?.face),
			pose: Boolean(pose?.pose),
			hands: Boolean(hands?.hands),
			poseModel: pose?.poseModel ?? face?.poseModel ?? 'lite',
			delegate: face?.delegate ?? 'CPU',
			errors: { ...face?.errors, ...pose?.errors, ...hands?.errors },
		};
	}

	private emitMergedFrame(role: WorkerRole, current: TrackingFrame): void {
		const face = this.latestFrames.face;
		const pose = this.latestFrames.pose;
		const hands = this.latestFrames.hands;
		const merged: TrackingFrame = {
			source: this.id,
			timestamp: current.timestamp,
			inferenceMs: current.inferenceMs,
			imageWidth: current.imageWidth,
			imageHeight: current.imageHeight,
			performance: {
				faceFps: face?.performance?.faceFps,
				poseFps: pose?.performance?.poseFps,
				handsFps: hands?.performance?.handsFps,
				faceInferenceMs: face?.performance?.faceInferenceMs,
				poseInferenceMs: pose?.performance?.poseInferenceMs,
				handsInferenceMs: hands?.performance?.handsInferenceMs,
			},
			confidence: { ...face?.confidence, ...pose?.confidence, ...hands?.confidence },
			diagnostics: { ...face?.diagnostics, ...pose?.diagnostics, ...hands?.diagnostics },
		};
		if (role === 'face') {
			if ('face' in current) merged.face = current.face;
			if ('faceLandmarks' in current) merged.faceLandmarks = current.faceLandmarks;
			if (current.faceMeshConnections) merged.faceMeshConnections = current.faceMeshConnections;
		} else if (role === 'pose') {
			merged.poseModel = current.poseModel;
			if ('pose' in current) merged.pose = current.pose;
			if ('poseWorld' in current) merged.poseWorld = current.poseWorld;
		} else {
			if ('hands' in current) merged.hands = current.hands;
		}
		this.onFrame?.(merged);
	}

	private fail(error: Error): void {
		this.readyRoles.clear();
		this.pending = { face: false, pose: false, hands: false };
		this.onStatus?.({ type: 'error', message: error.message });
		this.rejectReady?.(error);
		this.rejectReady = null;
	}
}
