import { getVoiceEdge } from '@/api/fetchEdgeTts';
import { getVoiceSandy } from '@/api/fetchFishAudio';
import { getVoiceLocal } from '@/api/fetchLocalTts';
import { Button } from '@/components/ui/button';
import { useAppSettings } from '@/context/AppSettingsContext';
import {
	getStoredEdgeTtsConfig,
	getStoredLocalTtsConfig,
	getStoredTtsProvider,
} from '@/lib/tts-provider';
import { Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import styles from './gifts.module.css';

export function PreviewVoice({ text }: { text: string }) {
	const { settings } = useAppSettings();
	const cached = useRef<HTMLAudioElement | null>(null);
	const [playing, setPlaying] = useState(false);
	const [loading, setLoading] = useState(false);
	const [failed, setFailed] = useState(false);
	const request = useRef<AbortController | null>(null);
	useEffect(
		() => () => {
			request.current?.abort();
			const player = cached.current;
			if (player) {
				player.onended = null;
				player.pause();
				URL.revokeObjectURL(player.src);
				cached.current = null;
			}
		},
		[],
	);
	async function synthesize(signal: AbortSignal) {
		switch (getStoredTtsProvider()) {
			case 'fish_audio':
				return getVoiceSandy(
					text,
					{ apiKey: settings?.fish_audio_key ?? '', voiceId: settings?.voice_id ?? '' },
					{ signal },
				);
			case 'local_tts':
				return getVoiceLocal(text, getStoredLocalTtsConfig(), { signal });
			default:
				return getVoiceEdge(text, getStoredEdgeTtsConfig(), { signal });
		}
	}
	async function play() {
		setFailed(false);
		if (playing) {
			cached.current?.pause();
			setPlaying(false);
			return;
		}
		setLoading(true);
		try {
			if (!cached.current) {
				const controller = new AbortController();
				request.current = controller;
				const blob = await synthesize(controller.signal);
				if (controller.signal.aborted) return;
				if (!blob.size) throw new Error('Audio vacío');
				const audio = new Audio();
				audio.src = URL.createObjectURL(blob);
				audio.onended = () => setPlaying(false);
				cached.current = audio;
			}
			cached.current.currentTime = 0;
			await cached.current.play();
			setPlaying(true);
		} catch {
			setFailed(true);
		} finally {
			setLoading(false);
		}
	}
	return (
		<>
			<Button variant='outline' disabled={loading} onClick={play}>
				{playing ? (
					<span aria-hidden className={styles.wave}>
						<i />
						<i />
						<i />
						<i />
						<i />
					</span>
				) : (
					<Volume2 />
				)}
				{loading ? 'Preparando voz…' : playing ? 'Detener voz' : 'Reproducir voz'}
			</Button>
			{failed && <p role='alert'>No se pudo reproducir la voz seleccionada.</p>}
		</>
	);
}
