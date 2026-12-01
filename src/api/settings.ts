import { backendClient } from '@/api/backendClient';
import type { AiProvider } from '@/lib/ai-provider';
import type { VrmTriggerRule } from '@/lib/avatar/vrmTriggerGraph';
import type { FeatureFlags } from '@/lib/feature-flags';
import type { PersonaProfile } from '@/lib/persona-profile';

/**
 * Único proveedor de TTS soportado. El onboarding antiguo guardaba 'fish', así que
 * el valor se normaliza a esta constante al leer y al escribir para no arrastrarlo.
 */
export const TTS_PROVIDER = 'fish_audio';

export type SavedChatWidget = {
	id: string;
	name: string;
	design: string;
	accentColor: string;
	messageShape?: 'rectangular' | 'rounded' | 'bubble';
	messageBorderWidth?: number;
	messageBorderColor?: string;
	decorativeIcon?: 'star' | 'heart' | 'sparkles' | null;
	iconPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
	imageUrl?: string;
	imageAssetPath?: string;
	roleColors?: Record<string, string>;
	fontStyle?: 'sans' | 'display' | 'geist' | 'mono' | 'unbounded';
	messageFontSize?: number;
	messageBackgroundColor?: string;
	messageTextColor?: string;
	imageSize?: number;
	usernameColor?: string;
	pronouns?: 'none' | 'she/her' | 'he/him' | 'they/them';
};

export type SettingsPayload = {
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
	feature_flags?: FeatureFlags;
	custom_banned_words?: string[];
	custom_banned_symbols?: string[];
	custom_banned_links?: string[];
	chunk_size?: number;
	chat_trigger_mode?: 'batch' | 'command';
	chat_command?: string;
	onboarding_completed?: boolean;
	vrm_trigger_rules?: VrmTriggerRule[];
	expression_hotkeys?: Record<string, string>;
	expression_intensities?: Record<string, number>;
	automatic_reaction_mappings?: Record<string, string>;
	automatic_reaction_scope?: 'pngtuber' | 'live2d' | 'vrm' | 'vtubestudio';
	chat_widgets?: SavedChatWidget[];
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

export type WidgetImageUploadResponse = {
	image_url: string;
	asset_path: string;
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

export async function uploadWidgetImage(
	file: File,
	widgetId: string,
	options: RequestAuthOptions = {},
): Promise<WidgetImageUploadResponse> {
	const formData = new FormData();
	formData.append('file', file);
	formData.append('widget_id', widgetId);
	const response = await backendClient.post<WidgetImageUploadResponse>(
		'/chat-widgets/assets',
		formData,
		{
			headers: buildAuthHeaders(options.token),
		},
	);
	return response.data;
}

export async function deleteWidgetImage(
	assetPath: string,
	options: RequestAuthOptions = {},
): Promise<void> {
	await backendClient.delete('/chat-widgets/assets', {
		data: { asset_path: assetPath },
		headers: buildAuthHeaders(options.token),
	});
}

export async function createWidgetAccessToken(
	widgetId: string,
	options: RequestAuthOptions = {},
): Promise<string> {
	const response = await backendClient.post<{ token: string }>(
		`/chat-widgets/${encodeURIComponent(widgetId)}/token`,
		null,
		{ headers: buildAuthHeaders(options.token) },
	);
	return response.data.token;
}

export async function revokeWidgetAccessToken(
	widgetId: string,
	options: RequestAuthOptions = {},
): Promise<void> {
	await backendClient.delete(`/chat-widgets/${encodeURIComponent(widgetId)}/token`, {
		headers: buildAuthHeaders(options.token),
	});
}
