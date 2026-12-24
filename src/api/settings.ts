import { backendClient } from '@/api/backendClient';
import type { AiProvider } from '@/lib/ai-provider';
import type { SavedVrmIdlePreset } from '@/lib/avatar/vrmIdle';
import type { SavedVrmScene } from '@/lib/avatar/vrmScenes';
import type { VrmTriggerRule } from '@/lib/avatar/vrmTriggerGraph';
import type { SavedCharacterProfile } from '@/lib/character-profiles';
import type { FeatureFlags } from '@/lib/feature-flags';
import type { PersonaProfile } from '@/lib/persona-profile';

/**
 * Único proveedor de TTS soportado. El onboarding antiguo guardaba 'fish', así que
 * el valor se normaliza a esta constante al leer y al escribir para no arrastrarlo.
 */
export const TTS_PROVIDER = 'fish_audio';

export type MemoryOptions = {
	enabled: boolean;
	creator?: boolean;
	viewer?: boolean;
	pending?: boolean;
	event?: boolean;
};
export type SocialRule = { enabled: boolean; cooldown: number; prompt: string };
export type SocialSettings = {
	follow: SocialRule;
	share: SocialRule;
	like: SocialRule & { milestone: number };
};
export type SettingsPayload = {
	tiktok_social?: SocialSettings;
	long_memory?: MemoryOptions;
	twitch_channel?: string;
	twitch_client_id?: string;
	twitch_client_secret?: string;
	redirect_uri?: string;
	gemini_api_key?: string;
	twitch_bot_account?: string;
	ai_provider?: AiProvider;
	openrouter_api_key?: string;
	openrouter_model?: string;
	local_api_url?: string;
	local_model?: string;
	stt_provider?: string;
	tts_provider?: string;
	azure_speech_key?: string;
	azure_region?: string;
	language?: string;
	fish_audio_key?: string;
	voice_id?: string;
	persona_profile?: PersonaProfile;
	character_profiles?: SavedCharacterProfile[];
	vrm_idle_presets?: SavedVrmIdlePreset[];
	vrm_scenes?: SavedVrmScene[];
	feature_flags?: FeatureFlags;
	custom_banned_words?: string[];
	custom_banned_symbols?: string[];
	custom_banned_links?: string[];
	chunk_size?: number;
	chat_trigger_mode?: 'batch' | 'command' | 'smart';
	smart_chat?: {
		autonomy?: boolean;
		options?: Partial<import('@/lib/autonomyOptions').Preferences>;
		frequency?: number;
		cooldown?: number;
		deduplicate?: boolean;
		mentions?: boolean;
	};
	chat_command?: string;
	onboarding_completed?: boolean;
	conversation_memory_enabled?: boolean;
	vrm_trigger_rules?: VrmTriggerRule[];
	expression_hotkeys?: Record<string, string>;
	expression_intensities?: Record<string, number>;
	automatic_reaction_mappings?: Record<string, string>;
	automatic_reaction_scope?: 'pngtuber' | 'live2d' | 'vrm' | 'vtubestudio';
};

/**
 * Payload de escritura. `tts_provider` va estrechado a la constante para que un
 * literal suelto ('fish') no compile; la lectura sigue aceptando lo que haya
 * guardado el backend en perfiles antiguos.
 */
export type SettingsUpdate = Omit<SettingsPayload, 'tts_provider'> & {
	tts_provider?: string;
};

export type SettingsResponse = {
	settings: SettingsPayload | null;
};

type RequestAuthOptions = {
	token?: string | null;
};

const buildAuthHeaders = (token?: string | null) =>
	token
		? {
				Authorization: `Bearer ${token}`,
			}
		: undefined;

export async function getSettings(options: RequestAuthOptions = {}): Promise<SettingsResponse> {
	const response = await backendClient.get('/settings', {
		headers: buildAuthHeaders(options.token),
	});
	return response.data;
}

export async function saveSettings(
	payload: SettingsUpdate,
	options: RequestAuthOptions = {},
): Promise<SettingsResponse> {
	const response = await backendClient.put('/settings', payload, {
		headers: buildAuthHeaders(options.token),
	});
	return response.data;
}
