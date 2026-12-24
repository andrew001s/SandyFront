import { type Preferences, preferences } from './autonomyOptions';
type Options = {
	options?: Partial<Preferences>;
	enabled?: boolean;
	running: boolean;
	initiative?: number;
};
export class Autonomy {
	private prefs = preferences();
	private turn?: AbortController;
	private timer?: ReturnType<typeof setTimeout>;
	private recent: string[] = [];
	constructor(
		private generate: (signal: AbortSignal, event?: string) => Promise<string>,
		private say?: (text: string, signal: AbortSignal) => Promise<void>,
		private speaking = () => false,
		private interrupt?: () => void,
	) {}
	start(options: Options) {
		if (!options.enabled || !options.running) return this.stop();
		const next = preferences(options.options);
		if (this.running && JSON.stringify(next) === JSON.stringify(this.prefs)) return;
		this.prefs = next;
		if (!next.events || !next.triggers.includes(this.pending?.trigger ?? ''))
			this.pending = undefined;
		this.delay =
			this.prefs.silence * 1000 +
			(this.prefs.initiative ? Math.max(0, 50 - (options.initiative ?? 50)) * 1800 : 0);
		this.running = true;
		this.reschedule();
	}
	private running = false;
	private count = 0;
	private next = Number.NEGATIVE_INFINITY;
	private delay = 90000;
	stop() {
		this.running = false;
		this.turn?.abort();
		clearTimeout(this.timer);
	}
	private blockers = new Set<symbol>();
	busy() {
		const token = Symbol();
		this.blockers.add(token);
		this.activity();
		return () => {
			if (this.blockers.delete(token)) this.activity();
		};
	}
	audioFinished() {
		if (this.timer !== undefined) this.reschedule();
	}
	activity() {
		this.count = 0;
		this.reschedule();
	}
	private reschedule() {
		this.turn?.abort();
		if (!this.running) return;
		clearTimeout(this.timer);
		this.timer = undefined;
		if (this.blockers.size || this.count >= this.prefs.limit) return;
		this.schedule();
	}
	private seen = new Map<string, number>();
	private pending?: { trigger: string; at: number };
	event(id: string, kind: string, timestamp: number) {
		const trigger = kind === 'subscription_message' ? 'subscribe' : kind;
		const at = Math.min(Date.now(), timestamp);
		if (!this.running || !this.prefs.events || !this.prefs.triggers.includes(trigger)) return;
		if (!id || !Number.isFinite(at) || at <= Date.now() - 600000 || this.seen.has(id)) return;
		for (const [key, time] of this.seen) if (time <= Date.now() - 600000) this.seen.delete(key);
		this.seen.set(id, at);
		if (this.pending && this.pending.at > at) return;
		this.pending = { trigger, at };
		this.activity();
	}
	private schedule() {
		if (
			!this.pending &&
			(!this.prefs.idle || !(this.prefs.history || this.prefs.pending || this.prefs.new_topics))
		)
			return;
		this.timer = setTimeout(
			async () => {
				this.timer = undefined;
				if (this.speaking()) return this.reschedule();
				this.turn = new AbortController();
				const { signal } = this.turn;
				try {
					const event =
						this.pending && this.pending.at > Date.now() - 600000 ? this.pending : undefined;
					this.pending = undefined;
					if (!event && !this.prefs.idle) return;
					const text = (await this.generate(signal, event?.trigger)).trim();
					if (signal.aborted || this.speaking()) return;
					const key = text
						.toLowerCase()
						.replace(/[^\p{L}\p{N}]+/gu, ' ')
						.trim();
					if (!key || this.recent.includes(key)) return;
					this.next = Date.now();
					this.recent = [key, ...this.recent.slice(0, 4)];
					if (this.interrupt) signal.addEventListener('abort', this.interrupt, { once: true });
					this.count++;
					await this.say?.(text, signal);
					if (!signal.aborted && this.count < this.prefs.limit) this.schedule();
				} catch {
					// Esperar actividad real antes de volver a intentarlo.
					return;
				}
			},
			Math.max(this.delay, this.next + this.prefs.interval * 60000 - Date.now()),
		);
	}
}
