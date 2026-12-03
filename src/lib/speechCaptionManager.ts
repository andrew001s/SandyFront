import { bridgeOverlayChannel } from '@/lib/overlayRealtime';

type CaptionMessage =
	| { type: 'caption'; text: string }
	| { type: 'fullState'; text: string }
	| { type: 'requestState' };

/** Shares the currently spoken sentence with the dedicated OBS captions source. */
class SpeechCaptionManager {
	private channel: BroadcastChannel | null = null;
	private currentText = '';
	private listeners = new Set<(text: string) => void>();

	constructor() {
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
					} satisfies CaptionMessage);
					return;
				}
				if (
					(message.type === 'caption' || message.type === 'fullState') &&
					typeof message.text === 'string'
				) {
					this.setText(message.text);
				}
			};
			bridgeOverlayChannel(channel, 'sandy_speech_captions');
		} catch {
			this.channel = null;
		}
	}

	public publish(text: string): void {
		const next = text.slice(0, 500);
		this.setText(next);
		this.channel?.postMessage({ type: 'caption', text: next } satisfies CaptionMessage);
	}

	public clear(): void {
		this.publish('');
	}

	public subscribe(listener: (text: string) => void): () => void {
		this.listeners.add(listener);
		listener(this.currentText);
		return () => this.listeners.delete(listener);
	}

	private setText(text: string): void {
		this.currentText = text.slice(0, 500);
		for (const listener of this.listeners) listener(this.currentText);
	}
}

export const speechCaptionManager = new SpeechCaptionManager();
