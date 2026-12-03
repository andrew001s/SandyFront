export type LocalSttStatus = 'loading' | 'ready' | 'transcribing' | 'error';

type PendingRequest = {
	resolve: (text: string) => void;
	reject: (error: Error) => void;
};

export class LocalSttClient {
	private worker: Worker;
	private nextId = 1;
	private pending = new Map<number, PendingRequest>();
	private onStatus: (status: LocalSttStatus, detail?: string) => void;
	private preparation: Promise<void> | null = null;

	constructor(onStatus: (status: LocalSttStatus, detail?: string) => void) {
		this.onStatus = onStatus;
		this.worker = new Worker(new URL('../workers/localStt.worker.ts', import.meta.url), {
			type: 'module',
		});
		this.worker.onmessage = (event: MessageEvent) => {
			const data = event.data as {
				type: 'status' | 'result';
				status?: LocalSttStatus;
				detail?: string;
				id?: number;
				text?: string;
				error?: string;
			};
			if (data.type === 'status' && data.status) {
				this.onStatus(data.status, data.detail);
				return;
			}
			if (data.type !== 'result' || data.id === undefined) return;
			const request = this.pending.get(data.id);
			if (!request) return;
			this.pending.delete(data.id);
			if (data.error) request.reject(new Error(data.error));
			else request.resolve(data.text ?? '');
		};
		this.worker.onerror = (event) => {
			this.onStatus('error', event.message || 'No se pudo iniciar Whisper local.');
			for (const request of this.pending.values()) request.reject(new Error(event.message));
			this.pending.clear();
		};
	}

	transcribe(audio: Float32Array, language: string): Promise<string> {
		const id = this.nextId++;
		const copy = audio.slice();
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			this.worker.postMessage({ id, type: 'transcribe', audio: copy, language }, [copy.buffer]);
		});
	}

	prepare(): Promise<void> {
		if (this.preparation) return this.preparation;
		const id = this.nextId++;
		this.preparation = new Promise<void>((resolve, reject) => {
			this.pending.set(id, { resolve: () => resolve(), reject });
			this.worker.postMessage({ id, type: 'prepare' });
		}).catch((error: unknown) => {
			this.preparation = null;
			throw error;
		});
		return this.preparation;
	}

	destroy() {
		this.worker.terminate();
		this.preparation = null;
		for (const request of this.pending.values())
			request.reject(new Error('Transcripción cancelada.'));
		this.pending.clear();
	}
}
