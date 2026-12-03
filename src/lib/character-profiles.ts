import type { PersonaProfile } from '@/lib/persona-profile';
import type { TtsProvider } from '@/lib/tts-provider';
import type { EdgeTtsConfig } from '@/lib/tts-provider';

/** Perfil por cuenta. Nunca incluye claves ni direcciones de proveedores locales. */
export interface SavedCharacterProfile {
	id: string;
	name: string;
	persona_profile?: PersonaProfile;
	tts_provider: TtsProvider;
	voice_id?: string;
	language?: string;
	edge_tts?: EdgeTtsConfig;
	local_tts_voice?: string;
}
