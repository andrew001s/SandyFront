import type {
	TrackingFeatures,
	TrackingFrame,
	TrackingSourceAdapter,
	TrackingSourceStatus,
} from './types';

type WorkerMessage =
	| { type: 'ready'; features: TrackingSourceStatus['features'] }
	| { type: 'configured'; features: TrackingSourceStatus['features'] }
	| { type: 'result'; frame: TrackingFrame }
	| { type: 'error'; message: string };

/** MediaPipe webcam source. Other adapters can implement the same source contract. */
export class MediaPipeWorkerSource implements TrackingSourceAdapter {
	public readonly id = 'mediapipe-camera' as const;
	public readonly label = 'Cámara del dispositivo';
	public readonly available = true;
	private worker: Worker | null = null;
	private onFrame: ((frame: TrackingFrame) => void) | null = null;
	private onStatus: ((status: TrackingSourceStatus) => void) | null = null;
	private isReady = false;
	private pending = false;
	private readyPromise: Promise<void> | null = null;
	private resolveReady: (() => void) | null = null;
	private rejectReady: ((error: Error) => void) | null = null;

	public get ready(): boolean {
		return this.isReady;
	}

	public async start(
		onFrame: (frame: TrackingFrame) => void,
		onStatus: (status: TrackingSourceStatus) => void,
		features: TrackingFeatures,
	): Promise<void> {
		if (this.worker) return this.readyPromise ?? Promise.resolve();
		this.onFrame = onFrame;
		this.onStatus = onStatus;
		this.worker = new Worker('/face-tracking.worker.js');
		this.readyPromise = new Promise<void>((resolve, reject) => {
			this.resolveReady = resolve;
			this.rejectReady = reject;
		});
		this.worker.onmessage = (event: MessageEvent<WorkerMessage>) => this.handleMessage(event.data);
		this.worker.onerror = (event) =>
			this.fail(new Error(event.message || 'No se pudo iniciar el motor local de tracking.'));
		this.worker.postMessage({ type: 'init', features });
		return this.readyPromise;
	}

	public setFeatures(features: TrackingFeatures): void {
		this.worker?.postMessage({ type: 'configure', features });
	}

	public setDiagnostics(enabled: boolean): void {
		this.worker?.postMessage({ type: 'diagnostics', enabled });
	}

	public process(bitmap: ImageBitmap, timestamp: number): boolean {
		if (!this.worker || !this.isReady || this.pending) return false;
		this.pending = true;
		try {
			this.worker.postMessage({ type: 'frame', bitmap, timestamp }, [bitmap]);
			return true;
		} catch {
			this.pending = false;
			return false;
		}
	}

	public async stop(): Promise<void> {
		this.resolveReady?.();
		this.isReady = false;
		this.pending = false;
		this.worker?.terminate();
		this.worker = null;
		this.onFrame = null;
		this.onStatus = null;
		this.readyPromise = null;
		this.resolveReady = null;
		this.rejectReady = null;
	}

	private handleMessage(message: WorkerMessage): void {
		if (message.type === 'ready' || message.type === 'configured') {
			this.isReady = true;
			this.onStatus?.({ type: message.type, features: message.features });
			if (message.type === 'ready') {
				this.resolveReady?.();
				this.resolveReady = null;
				this.rejectReady = null;
			}
			return;
		}
		if (message.type === 'error') {
			this.fail(new Error(message.message));
			return;
		}
		this.pending = false;
		this.onFrame?.(message.frame);
	}

	private fail(error: Error): void {
		this.isReady = false;
		this.onStatus?.({ type: 'error', message: error.message });
		this.rejectReady?.(error);
		this.rejectReady = null;
	}
}
