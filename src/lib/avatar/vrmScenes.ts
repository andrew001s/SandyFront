import { DEFAULT_VRM_BACKGROUND_STATE, type VrmBackgroundState } from '@/lib/avatar/vrmBackground';
import { type VrmIdleSettings, normalizeVrmIdleSettings } from '@/lib/avatar/vrmIdle';
import type { VrmCameraPreset, VrmCameraTransform } from '@/lib/avatar/vrmViewer';

export interface VrmSceneCameraState {
	preset: VrmCameraPreset;
	transform: VrmCameraTransform | null;
}

export interface SavedVrmScene {
	id: string;
	name: string;
	background: VrmBackgroundState;
	idle: VrmIdleSettings;
	camera?: VrmSceneCameraState;
}

const STORAGE_KEY = 'sandy_vrm_scenes_v1';

export function getSavedVrmScenes(): SavedVrmScene[] {
	if (typeof window === 'undefined') return [];
	try {
		const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
		return normalizeSavedVrmScenes(parsed);
	} catch {
		return [];
	}
}

export function normalizeSavedVrmScenes(value: unknown): SavedVrmScene[] {
	if (!Array.isArray(value)) return [];
	return value
		.filter((value): value is SavedVrmScene => {
			if (typeof value !== 'object' || value === null) return false;
			const candidate = value as Partial<SavedVrmScene>;
			return (
				typeof candidate.id === 'string' &&
				typeof candidate.name === 'string' &&
				typeof candidate.background === 'object' &&
				candidate.background !== null &&
				typeof candidate.idle === 'object' &&
				candidate.idle !== null
			);
		})
		.map((scene) => ({
			id: scene.id,
			name: scene.name.trim().slice(0, 28),
			background: {
				...DEFAULT_VRM_BACKGROUND_STATE,
				...scene.background,
			},
			idle: normalizeVrmIdleSettings(scene.idle),
			...(scene.camera && isValidCameraState(scene.camera) ? { camera: scene.camera } : {}),
		}))
		.filter((scene) => scene.name.length > 0);
}

export function getCloudSyncableVrmScenes(scenes: SavedVrmScene[]): SavedVrmScene[] {
	return scenes
		.filter(
			(scene) =>
				scene.background.mode !== 'image' && !scene.background.imageUrl?.startsWith('data:'),
		)
		.slice(0, 50)
		.map((scene) => ({ ...scene, background: { ...scene.background, imageUrl: null } }));
}

export function saveVrmScene(
	name: string,
	background: VrmBackgroundState,
	idle: VrmIdleSettings,
	camera?: VrmSceneCameraState,
): SavedVrmScene[] | null {
	if (typeof window === 'undefined') return null;
	const normalizedName = name.trim().slice(0, 28);
	if (!normalizedName) return null;
	const scenes = getSavedVrmScenes();
	const existing = scenes.find(
		(scene) => scene.name.toLocaleLowerCase() === normalizedName.toLocaleLowerCase(),
	);
	const scene: SavedVrmScene = {
		id: existing?.id ?? globalThis.crypto?.randomUUID?.() ?? `scene-${Date.now()}`,
		name: normalizedName,
		background: { ...background },
		idle: normalizeVrmIdleSettings(idle),
		...((camera ?? existing?.camera) ? { camera: camera ?? existing?.camera } : {}),
	};
	const next = [...scenes.filter((item) => item.id !== scene.id), scene];
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		return next;
	} catch {
		return null;
	}
}

function isValidCameraState(value: unknown): value is VrmSceneCameraState {
	if (typeof value !== 'object' || value === null) return false;
	const camera = value as Partial<VrmSceneCameraState>;
	if (camera.preset !== 'face' && camera.preset !== 'upperBody' && camera.preset !== 'fullBody')
		return false;
	if (camera.transform === null) return true;
	if (typeof camera.transform !== 'object' || camera.transform === null) return false;
	const { position, target, zoom } = camera.transform;
	const validVector = (vector: unknown) => {
		if (typeof vector !== 'object' || vector === null) return false;
		const point = vector as { x?: unknown; y?: unknown; z?: unknown };
		return [point.x, point.y, point.z].every(
			(axis) => typeof axis === 'number' && Number.isFinite(axis),
		);
	};
	return (
		validVector(position) &&
		validVector(target) &&
		(zoom === undefined || (typeof zoom === 'number' && Number.isFinite(zoom)))
	);
}

export function deleteVrmScene(id: string): SavedVrmScene[] | null {
	if (typeof window === 'undefined') return null;
	const next = getSavedVrmScenes().filter((scene) => scene.id !== id);
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		return next;
	} catch {
		return null;
	}
}
