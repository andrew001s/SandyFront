import { getStoredAiProvider } from '@/lib/ai-provider';
import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import { Autonomy } from '@/lib/autonomy';
import { resolveLocalAiSettings } from '@/lib/local-ai-config';
import { singleChunkStream, speakTextStream } from '@/lib/speechPipeline';
import { cleanSpeechText } from '@/lib/speechText';
import { streamAiResponse } from './aiResponse';
import type { SettingsPayload } from './settings';

export function createAutonomousTurn(
	initial: SettingsPayload,
	show: (text: string) => void,
	canRun?: () => Promise<boolean>,
	current: () => SettingsPayload = () => initial,
) {
	const queue = AudioQueueManager.getInstance();
	let ownsAudio = false;
	return new Autonomy(
		async (signal, event) => {
			if (canRun && (!(await canRun()) || signal.aborted)) return '';
			const settings = current();
			let text = '';
			for await (const part of streamAiResponse({
				provider: getStoredAiProvider() ?? settings.ai_provider ?? 'gemini',
				local: resolveLocalAiSettings(settings),
				signal,
				source: 'autonomous',
				event,
				message: 'Inicia una conversación breve durante esta pausa.',
			})) {
				if (signal.aborted) return '';
				text += part;
			}
			return cleanSpeechText(text);
		},
		async (text, signal) => {
			const settings = current();
			show(text);
			if (settings.feature_flags?.voice_replies === false || signal.aborted) return;
			ownsAudio = true;
			try {
				await speakTextStream(singleChunkStream(text), {
					priority: 1,
					signal,
					fish: { apiKey: settings.fish_audio_key ?? '', voiceId: settings.voice_id ?? '' },
				});
			} finally {
				if (queue.isSpeechActive()) {
					const off = queue.subscribeSpeechState((active) => {
						if (!active) {
							ownsAudio = false;
							off();
						}
					});
				} else ownsAudio = false;
			}
		},
		() => queue.isSpeechActive(),
		() => {
			if (ownsAudio) {
				ownsAudio = false;
				queue.clearQueue();
			}
		},
	);
}
