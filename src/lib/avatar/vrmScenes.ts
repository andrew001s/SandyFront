import { DEFAULT_VRM_BACKGROUND_STATE, type VrmBackgroundState } from '@/lib/avatar/vrmBackground';
import { type VrmIdleSettings, normalizeVrmIdleSettings } from '@/lib/avatar/vrmIdle';

export interface SavedVrmScene {
	id: string;
	name: string;
	background: VrmBackgroundState;
	idle: VrmIdleSettings;
}

const STORAGE_KEY = 'sandy_vrm_scenes_v1';

export function getSavedVrmScenes(): SavedVrmScene[] {
	if (typeof window === 'undefined') return [];
	try {
		const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
		if (!Array.isArray(parsed)) return [];
		return parsed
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
			}))
			.filter((scene) => scene.name.length > 0);
	} catch {
		return [];
	}
}

export function saveVrmScene(
	name: string,
	background: VrmBackgroundState,
	idle: VrmIdleSettings,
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
	};
	const next = [...scenes.filter((item) => item.id !== scene.id), scene];
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		return next;
	} catch {
		return null;
	}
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
