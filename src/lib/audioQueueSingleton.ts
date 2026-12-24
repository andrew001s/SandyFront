import { speechCaptionManager } from '@/lib/speechCaptionManager';

export type LipSyncClock = () => number;

export interface LipSyncHandlerObject {
	prepare?: (audioBlob: Blob) => Promise<void>;
	start: (audioBlob: Blob, clock?: LipSyncClock) => Promise<void> | void;
	stop?: () => void;
}

export type LipSyncHandler =
	| LipSyncHandlerObject
	| ((audioBlob: Blob, clock?: LipSyncClock) => Promise<void> | void);

type TikTokReaction = { kind: 'social' | 'support'; createdAt: number };

export class AudioQueueManager {
	private static instance: AudioQueueManager;
	private discarded = new WeakSet<TikTokReaction>();
	private queue: {
		reaction?: TikTokReaction;
		priority: number;
		blob: Blob;
		url: string;
		caption?: string;
		onStarted?: () => void;
	}[] = [];
	private isPlaying = false;
	private playbackGeneration = 0;
	private audioElement: HTMLAudioElement | null = null;
	private mirrorAudioElement: HTMLAudioElement | null = null;
	private primarySinkId = '';
	private mirrorSinkId = '';
	private callbacks: Set<(isPlaying: boolean) => void> = new Set();
	private speechSessions = new Set<AbortController>();
	private speechStateCallbacks = new Set<(active: boolean) => void>();
	private playbackErrorCallbacks = new Set<(error: unknown) => void>();
	/** Manejador de Lip Sync con soporte de preparación sin retraso y reloj de alta resolución. */
	private lipSyncHandler: LipSyncHandler | null = null;

	private constructor() {
		if (typeof window !== 'undefined') {
			try {
				this.primarySinkId = window.localStorage.getItem('sandy_audio_primary_sink_id') || '';
				this.mirrorSinkId = window.localStorage.getItem('sandy_audio_mirror_sink_id') || '';
			} catch {
				// Ignorar fallback de almacenamiento
			}
		}
	}

	static getInstance(): AudioQueueManager {
		if (!AudioQueueManager.instance) {
			AudioQueueManager.instance = new AudioQueueManager();
		}
		return AudioQueueManager.instance;
	}

	setAudioElement(element: HTMLAudioElement | null, mirrorElement?: HTMLAudioElement | null) {
		this.audioElement = element;
		if (mirrorElement !== undefined) {
			this.mirrorAudioElement = mirrorElement;
		}

		if (element) {
			if (this.primarySinkId && 'setSinkId' in element) {
				void (element as unknown as { setSinkId: (id: string) => Promise<void> })
					.setSinkId(this.primarySinkId)
					.catch(() => {
						// Ignorar fallo inicial de sinkId
					});
			}

			element.onended = () => {
				if (element.src) {
					URL.revokeObjectURL(element.src);
				}
				if (this.mirrorAudioElement) {
					try {
						this.mirrorAudioElement.pause();
						this.mirrorAudioElement.src = '';
					} catch {
						// Ignorar fallo al pausar elemento espejo
					}
				}
				if (
					this.lipSyncHandler &&
					typeof this.lipSyncHandler === 'object' &&
					this.lipSyncHandler.stop
				) {
					this.lipSyncHandler.stop();
				}
				this.isPlaying = false;
				if (this.queue.length === 0) speechCaptionManager.clear();
				this.notifyStateChange();
				void this.playNext();
			};

			// If audio arrived before the player mounted, resume playback now.
			if (!this.isPlaying && this.queue.length > 0) {
				void this.playNext();
			}
		}

		if (this.mirrorAudioElement && this.mirrorSinkId && 'setSinkId' in this.mirrorAudioElement) {
			void (this.mirrorAudioElement as unknown as { setSinkId: (id: string) => Promise<void> })
				.setSinkId(this.mirrorSinkId)
				.catch(() => {
					// Ignorar fallo inicial de mirror sinkId
				});
		}
	}

	async setPrimarySinkId(sinkId: string): Promise<boolean> {
		this.primarySinkId = sinkId;
		if (typeof window !== 'undefined') {
			try {
				window.localStorage.setItem('sandy_audio_primary_sink_id', sinkId);
			} catch {
				// Ignorar fallo de almacenamiento
			}
		}

		if (this.audioElement && 'setSinkId' in this.audioElement) {
			try {
				await (
					this.audioElement as unknown as { setSinkId: (id: string) => Promise<void> }
				).setSinkId(sinkId);
				return true;
			} catch {
				return false;
			}
		}
		return false;
	}

	async setMirrorSinkId(sinkId: string): Promise<boolean> {
		this.mirrorSinkId = sinkId;
		if (typeof window !== 'undefined') {
			try {
				window.localStorage.setItem('sandy_audio_mirror_sink_id', sinkId);
			} catch {
				// Ignorar fallo de almacenamiento
			}
		}

		if (this.mirrorAudioElement && 'setSinkId' in this.mirrorAudioElement) {
			try {
				await (
					this.mirrorAudioElement as unknown as { setSinkId: (id: string) => Promise<void> }
				).setSinkId(sinkId);
				return true;
			} catch {
				return false;
			}
		}
		return false;
	}

	getPrimarySinkId(): string {
		return this.primarySinkId;
	}

	getMirrorSinkId(): string {
		return this.mirrorSinkId;
	}

	resumePlayback(): void {
		const nextAudio = this.queue[0];
		const element = this.audioElement;
		if (!nextAudio || !element || this.isPlaying || element.src !== nextAudio.url) return;

		// Call play synchronously inside the user gesture; waiting for async
		// decoding/preparation first would lose the browser's autoplay permission.
		this.isPlaying = true;
		void element
			.play()
			.then(() => {
				if (this.queue[0] === nextAudio) this.queue.shift();
				if (this.mirrorAudioElement && this.mirrorSinkId) {
					this.mirrorAudioElement.src = nextAudio.url;
					this.mirrorAudioElement.currentTime = 0;
					void this.mirrorAudioElement.play().catch(() => undefined);
				}
				this.notifyStateChange();
			})
			.catch((error: unknown) => {
				this.isPlaying = false;
				for (const callback of this.playbackErrorCallbacks) callback(error);
				this.notifyStateChange();
			});
	}

	setLipSyncHandler(handler: LipSyncHandler | null) {
		this.lipSyncHandler = handler;
	}

	beginSpeechSession(): AbortSignal {
		const controller = new AbortController();
		this.speechSessions.add(controller);
		this.notifySpeechStateChange();
		return controller.signal;
	}

	endSpeechSession(signal: AbortSignal): void {
		for (const controller of this.speechSessions) {
			if (controller.signal === signal) this.speechSessions.delete(controller);
		}
		this.notifySpeechStateChange();
	}

	isSpeechActive(): boolean {
		return this.speechSessions.size > 0 || this.isPlaying || this.queue.length > 0;
	}

	subscribeSpeechState(callback: (active: boolean) => void): () => void {
		this.speechStateCallbacks.add(callback);
		callback(this.isSpeechActive());
		return () => this.speechStateCallbacks.delete(callback);
	}

	subscribePlaybackError(callback: (error: unknown) => void): () => void {
		this.playbackErrorCallbacks.add(callback);
		return () => this.playbackErrorCallbacks.delete(callback);
	}

	subscribe(callback: (isPlaying: boolean) => void) {
		this.callbacks.add(callback);
		return () => {
			this.callbacks.delete(callback);
		};
	}

	private notifyStateChange() {
		for (const callback of this.callbacks) {
			callback(this.isPlaying);
		}
		this.notifySpeechStateChange();
	}

	private notifySpeechStateChange() {
		const active = this.isSpeechActive();
		for (const callback of this.speechStateCallbacks) {
			callback(active);
		}
	}

	async addToQueue(
		audioBlob: Blob,
		caption?: string,
		sessionSignal?: AbortSignal,
		onStarted?: () => void,
		priority = 6,
		reaction?: TikTokReaction,
	) {
		if (sessionSignal?.aborted || (reaction && this.discarded.has(reaction))) return;
		const audioUrl = URL.createObjectURL(audioBlob);
		const item = { reaction, blob: audioBlob, url: audioUrl, caption, onStarted, priority };
		// La voz en curso ya salió de la cola. Mantener el orden entre prioridades iguales.
		const before = this.queue.findIndex((pending) => pending.priority < priority);
		if (before < 0) this.queue.push(item);
		else this.queue.splice(before, 0, item);
		if (reaction) this.trimTikTok();
		if (!this.isPlaying) {
			await this.playNext();
		}
	}

	private trimTikTok() {
		const now = performance.now();
		const pending = new Set<TikTokReaction>();
		this.queue = this.queue.filter(({ reaction, url }) => {
			if (!reaction) return true;
			if (reaction.kind !== 'social' || now - reaction.createdAt <= 30000) {
				pending.add(reaction);
				if (pending.size <= 5) return true;
			}
			URL.revokeObjectURL(url);
			this.discarded.add(reaction);
			return false;
		});
	}
	private async playNext() {
		if (!this.isPlaying && this.queue.length) {
			this.trimTikTok();
			if (!this.queue.length) {
				speechCaptionManager.clear();
				this.notifyStateChange();
				return;
			}
		}
		if (this.queue.length > 0 && !this.isPlaying && this.audioElement) {
			const generation = this.playbackGeneration;
			this.isPlaying = true;
			this.notifyStateChange();
			const nextAudio = this.queue.shift();
			if (nextAudio) {
				speechCaptionManager.publish(nextAudio.caption ?? '');
				this.audioElement.src = nextAudio.url;

				// Iniciar el audio sin esperar el análisis de lip-sync. El manejador
				// prepara los frames desde onplay y los alinea con currentTime.
				if (generation !== this.playbackGeneration) {
					URL.revokeObjectURL(nextAudio.url);
					return;
				}

				// 2. Reloj continuo de alta resolución a 60 FPS
				// (evita desfases y micro-congelamientos por los saltos de ~200ms de currentTime)
				let lastMediaTime = 0;
				let lastSyncTime = performance.now();
				const getHighResClock = (): number => {
					const element = this.audioElement;
					if (!element) return 0;
					const now = performance.now();
					const mediaTime = element.currentTime;
					if (mediaTime !== lastMediaTime) {
						lastMediaTime = mediaTime;
						lastSyncTime = now;
						return mediaTime;
					}
					return Math.max(0, lastMediaTime + (now - lastSyncTime) / 1000);
				};

				this.audioElement.onplay = () => {
					nextAudio.onStarted?.();
					lastMediaTime = this.audioElement?.currentTime ?? 0;
					lastSyncTime = performance.now();
					const handler = this.lipSyncHandler;
					if (typeof handler === 'object' && handler?.start) {
						void handler.start(nextAudio.blob, getHighResClock);
					} else if (typeof handler === 'function') {
						void handler(nextAudio.blob, getHighResClock);
					}
				};

				try {
					await this.audioElement.play();
					if (this.mirrorAudioElement && this.mirrorSinkId) {
						this.mirrorAudioElement.src = nextAudio.url;
						this.mirrorAudioElement.currentTime = 0;
						this.mirrorAudioElement.play().catch(() => {
							// Ignorar fallo en elemento espejo
						});
					}
				} catch (error) {
					console.error('Error reproduciendo audio:', error);
					for (const callback of this.playbackErrorCallbacks) callback(error);
					this.isPlaying = false;
					if (error instanceof Error && error.name === 'NotAllowedError') {
						this.queue.unshift(nextAudio);
						this.notifyStateChange();
						return;
					}
					if (this.queue.length === 0) speechCaptionManager.clear();
					URL.revokeObjectURL(nextAudio.url);
					this.notifyStateChange();
					await this.playNext();
				}
			}
		}
	}

	clearQueue() {
		this.playbackGeneration += 1;
		for (const controller of this.speechSessions) controller.abort();
		this.speechSessions.clear();
		for (const audio of this.queue) {
			URL.revokeObjectURL(audio.url);
		}
		this.queue = [];
		if (
			this.lipSyncHandler &&
			typeof this.lipSyncHandler === 'object' &&
			this.lipSyncHandler.stop
		) {
			this.lipSyncHandler.stop();
		}
		if (this.mirrorAudioElement) {
			this.mirrorAudioElement.pause();
			this.mirrorAudioElement.onplay = null;
			this.mirrorAudioElement.src = '';
		}
		if (this.audioElement) {
			this.audioElement.pause();
			this.audioElement.onplay = null;
			if (this.audioElement.src) {
				URL.revokeObjectURL(this.audioElement.src);
			}
			this.audioElement.src = '';
		}
		this.isPlaying = false;
		speechCaptionManager.clear();
		this.notifyStateChange();
	}
}
