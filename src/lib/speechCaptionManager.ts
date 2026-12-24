import { bridgeOverlayChannel } from '@/lib/overlayRealtime';
import { cleanSpeechText } from '@/lib/speechText';

export type SpeechCaptionSettings = {
	enabled: boolean;
	x: number;
	y: number;
	fontSize: number;
	textColor: string;
	backgroundColor: string;
	backgroundOpacity: number;
};

export type SpeechCaptionState = {
	text: string;
	settings: SpeechCaptionSettings;
	previewing: boolean;
};

export const DEFAULT_SPEECH_CAPTION_SETTINGS: SpeechCaptionSettings = {
	enabled: false,
	x: 50,
	y: 86,
	fontSize: 34,
	textColor: '#ffffff',
	backgroundColor: '#0e1022',
	backgroundOpacity: 68,
};

const SETTINGS_KEY = 'sandy:speech-caption-settings';

type CaptionMessage =
	| { type: 'caption'; text: string }
	| { type: 'settings'; settings: SpeechCaptionSettings }
	| { type: 'fullState'; text: string; settings: SpeechCaptionSettings }
	| { type: 'requestState' };

function normalizeSettings(value: unknown): SpeechCaptionSettings {
	if (!value || typeof value !== 'object') return { ...DEFAULT_SPEECH_CAPTION_SETTINGS };
	const raw = value as Partial<SpeechCaptionSettings>;
	const color = (candidate: unknown, fallback: string) =>
		typeof candidate === 'string' && /^#[\da-f]{6}$/i.test(candidate) ? candidate : fallback;
	const bounded = (candidate: unknown, fallback: number, min: number, max: number) =>
		typeof candidate === 'number' && Number.isFinite(candidate)
			? Math.min(max, Math.max(min, candidate))
			: fallback;
	return {
		enabled: raw.enabled === true,
		x: bounded(raw.x, 50, 6, 94),
		y: bounded(raw.y, 86, 4, 96),
		fontSize: bounded(raw.fontSize, 34, 16, 64),
		textColor: color(raw.textColor, DEFAULT_SPEECH_CAPTION_SETTINGS.textColor),
		backgroundColor: color(raw.backgroundColor, DEFAULT_SPEECH_CAPTION_SETTINGS.backgroundColor),
		backgroundOpacity: bounded(raw.backgroundOpacity, 68, 0, 95),
	};
}

/** Syncs speech captions and appearance from the studio to the selected avatar overlay. */
class SpeechCaptionManager {
	private channel: BroadcastChannel | null = null;
	private currentText = '';
	private previewing = false;
	private settings = { ...DEFAULT_SPEECH_CAPTION_SETTINGS };
	private listeners = new Set<(state: SpeechCaptionState) => void>();

	constructor() {
		if (typeof localStorage !== 'undefined') {
			try {
				this.settings = normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'));
			} catch {
				this.settings = { ...DEFAULT_SPEECH_CAPTION_SETTINGS };
			}
		}
		if (typeof BroadcastChannel === 'undefined') return;
		try {
			const channel = new BroadcastChannel('sandy_speech_captions');
			this.channel = channel;
			channel.onmessage = (event: MessageEvent<CaptionMessage>) => {
				const message = event.data;
				if (!message || typeof message !== 'object' || !('type' in message)) return;
				if (message.type === 'requestState') {
					channel.postMessage({
						type: 'fullState',
						text: this.currentText,
						settings: this.settings,
					} satisfies CaptionMessage);
					return;
				}
				if (message.type === 'settings' && message.settings) {
					this.setSettings(message.settings, false);
					return;
				}
				if (
					(message.type === 'caption' || message.type === 'fullState') &&
					typeof message.text === 'string'
				) {
					this.setText(message.text);
					if (message.type === 'fullState' && message.settings) {
						this.setSettings(message.settings, false);
					}
				}
			};
			bridgeOverlayChannel(channel, 'sandy_speech_captions');
		} catch {
			this.channel = null;
		}
	}

	public publish(text: string): void {
		const next = cleanSpeechText(text).slice(0, 500);
		this.setText(next);
		this.channel?.postMessage({ type: 'caption', text: next } satisfies CaptionMessage);
	}

	public getState(): SpeechCaptionState {
		return { text: this.currentText, settings: this.settings, previewing: this.previewing };
	}

	public setPreviewing(previewing: boolean): void {
		this.previewing = previewing;
		this.notify();
	}

	public setSettings(settings: SpeechCaptionSettings, broadcast = true, persist = true): void {
		this.settings = normalizeSettings(settings);
		if (persist) {
			try {
				localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
			} catch {
				// Keep the current session usable if storage is unavailable.
			}
		}
		this.notify();
		if (broadcast) {
			this.channel?.postMessage({
				type: 'settings',
				settings: this.settings,
			} satisfies CaptionMessage);
		}
	}

	public clear(): void {
		this.publish('');
	}

	public subscribe(listener: (state: SpeechCaptionState) => void): () => void {
		this.listeners.add(listener);
		listener(this.getState());
		return () => this.listeners.delete(listener);
	}

	private setText(text: string): void {
		this.currentText = cleanSpeechText(text).slice(0, 500);
		this.notify();
	}

	private notify(): void {
		const state = this.getState();
		for (const listener of this.listeners) listener(state);
	}
}

export const speechCaptionManager = new SpeechCaptionManager();
