import { MediaPipeWorkerSource } from './mediaPipeWorkerSource';
import type { TrackingSourceAdapter, TrackingSourceId } from './types';

type TrackingSourceFactory = () => TrackingSourceAdapter;

/** Registry keeps tracker selection independent from avatar rendering engines. */
class TrackingSourceRegistry {
	private readonly factories = new Map<TrackingSourceId, TrackingSourceFactory>();

	public register(id: TrackingSourceId, factory: TrackingSourceFactory): void {
		this.factories.set(id, factory);
	}

	public create(id: TrackingSourceId): TrackingSourceAdapter {
		const factory = this.factories.get(id);
		if (!factory) throw new Error(`La fuente de tracking “${id}” no está registrada.`);
		return factory();
	}

	public list(): TrackingSourceId[] {
		return [...this.factories.keys()];
	}
}

export const trackingSourceRegistry = new TrackingSourceRegistry();
trackingSourceRegistry.register('mediapipe-camera', () => new MediaPipeWorkerSource());
