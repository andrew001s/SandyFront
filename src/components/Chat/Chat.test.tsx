import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StreamChat from './Chat';

const mocks = vi.hoisted(() => ({
	addMessage: vi.fn(),
	getToken: vi.fn(async () => 'clerk-token'),
	toastError: vi.fn(),
	capturePosthog: vi.fn(),
}));

vi.mock('@/api/streamToken', () => ({
	fetchStreamToken: vi.fn(async () => ({ token: 'stream-token' })),
}));
vi.mock('@/context/AppSettingsContext', () => ({
	useAppSettings: () => ({ settings: { ai_provider: 'gemini' } }),
}));
vi.mock('@/context/MessagesContext', () => ({
	useMessages: () => ({ addMessage: mocks.addMessage }),
}));
vi.mock('@/hooks/useAvatar', () => ({
	useAvatar: () => ({
		sendAvatarPayload: vi.fn(),
		connect: vi.fn(),
		connected: false,
		connecting: false,
	}),
}));
vi.mock('@/hooks/useVoiceErrorReporter', () => ({
	useVoiceErrorReporter: () => ({ report: vi.fn(), reset: vi.fn() }),
}));
vi.mock('@/lib/avatar/vrmManager', () => ({ vrmManager: { handleAvatarTrigger: vi.fn() } }));
vi.mock('@/lib/speechPipeline', () => ({
	singleChunkStream: vi.fn(),
	speakTextStream: vi.fn(
		async (
			_stream: AsyncIterable<string>,
			options: { onSynthesisDuration?: (durationMs: number) => void },
		) => {
			options.onSynthesisDuration?.(42);
			return 'respuesta privada';
		},
	),
	speechDeduplicator: { isDuplicateOrRecent: vi.fn() },
}));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ getToken: mocks.getToken, isLoaded: true, isSignedIn: true }),
}));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError } }));
vi.mock('posthog-js', () => ({ default: { capture: mocks.capturePosthog } }));

class FakeEventSource {
	static instance: FakeEventSource;
	listeners = new Map<string, (event: MessageEvent<string>) => void>();
	onopen: (() => void) | null = null;
	onerror: (() => void) | null = null;

	constructor() {
		FakeEventSource.instance = this;
	}

	addEventListener(name: string, listener: (event: MessageEvent<string>) => void) {
		this.listeners.set(name, listener);
	}

	close = vi.fn();

	emit(name: string, data: unknown) {
		this.listeners.get(name)?.(new MessageEvent(name, { data: JSON.stringify(data) }));
	}
}

describe('StreamChat AI errors', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		localStorage.removeItem('sandy_ai_provider');
		vi.stubGlobal('EventSource', FakeEventSource);
	});

	afterEach(() => vi.unstubAllGlobals());

	it('notifies the user of a provider error while leaving ordinary system events as messages', async () => {
		const { container } = render(<StreamChat />);
		expect(container).toBeEmptyDOMElement();
		await waitFor(() => expect(FakeEventSource.instance?.listeners.has('system')).toBe(true));

		act(() => {
			FakeEventSource.instance.emit('system', {
				id: 'ai-error-1',
				type: 'system',
				message: 'Generic backend message',
				metadata: {
					source: 'ai_error',
					error: { code: 'error.insufficient-credits', provider: 'openrouter' },
				},
			});
			FakeEventSource.instance.emit('system', {
				id: 'system-1',
				type: 'system',
				message: 'Chat conectado',
			});
		});

		expect(mocks.toastError).toHaveBeenCalledTimes(1);
		expect(mocks.toastError).toHaveBeenCalledWith(
			expect.stringMatching(/OpenRouter.*créditos.*límite/),
			expect.any(Object),
		);
		expect(mocks.addMessage).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'system', content: expect.stringContaining('OpenRouter') }),
		);
		expect(mocks.addMessage).toHaveBeenCalledWith(
			expect.objectContaining({ type: 'system', content: 'Chat conectado' }),
		);
		expect(mocks.capturePosthog).toHaveBeenCalledWith(
			'ai_request_failed',
			expect.objectContaining({ code: 'error.insufficient-credits', provider: 'openrouter' }),
		);
	});

	it('tracks an AI speech response once without including its text or prompt', async () => {
		render(<StreamChat />);
		await waitFor(() => expect(FakeEventSource.instance?.listeners.has('speech')).toBe(true));

		const speech = {
			id: 'speech-1',
			type: 'speech',
			text: 'respuesta privada',
			metadata: {
				source: 'eventsub',
				eventKind: 'speech',
				message: 'prompt privado',
				response: 'respuesta privada',
			},
		};
		act(() => {
			FakeEventSource.instance.emit('speech', speech);
			FakeEventSource.instance.emit('speech', speech);
		});
		await waitFor(() => expect(mocks.capturePosthog).toHaveBeenCalledOnce());
		expect(mocks.capturePosthog).toHaveBeenCalledWith(
			'ai_response_succeeded',
			expect.objectContaining({
				provider: 'gemini',
				mode: 'voice',
				interaction_type: 'chat',
				tts_generation_ms: 42,
				tts_provider: 'edge_tts',
			}),
		);
		expect(JSON.stringify(mocks.capturePosthog.mock.calls)).not.toContain('prompt privado');
		expect(JSON.stringify(mocks.capturePosthog.mock.calls)).not.toContain('respuesta privada');
	});
});
import { Autonomy } from '@/lib/autonomy';
import { watchActivity } from '@/lib/conversationActivity';
it('suspende la autonomía mientras SandyCore está generando una respuesta', async () => {
	vi.stubGlobal('EventSource', FakeEventSource);
	const session = new Autonomy(async () => 'hola');
	const busy = vi.spyOn(session, 'busy');
	const off = watchActivity(session);
	const { unmount } = render(<StreamChat />);
	try {
		await waitFor(() =>
			expect(FakeEventSource.instance?.listeners.has('conversation_activity')).toBe(true),
		);
		FakeEventSource.instance.emit('conversation_activity', { active: true, id: 'turn' });
		expect(busy).toHaveBeenCalledOnce();
	} finally {
		unmount();
		off();
		vi.unstubAllGlobals();
	}
});

it('pronuncia una sola vez el regalo de TikTok sin dar voz a otras reacciones', async () => {
	const { singleChunkStream } = await import('@/lib/speechPipeline');
	vi.clearAllMocks();
	vi.stubGlobal('EventSource', FakeEventSource);
	const previous = FakeEventSource.instance;
	const { unmount } = render(<StreamChat />);
	try {
		await waitFor(() => expect(FakeEventSource.instance).not.toBe(previous));
		const emit = (id: string, source: string, enabled = true) =>
			FakeEventSource.instance.emit('reaction', {
				id,
				type: 'reaction',
				text: 'Gracias Paz',
				priority: 8,
				metadata: { source, voice_enabled: enabled },
			});
		emit('normal', 'eventsub');
		emit('silent', 'tiktok_gift', false);
		expect(singleChunkStream).not.toHaveBeenCalled();
		emit('gift', 'tiktok_gift');
		emit('gift', 'tiktok_gift');
		expect(singleChunkStream).toHaveBeenCalledExactlyOnceWith('Gracias Paz');
	} finally {
		unmount();
		vi.unstubAllGlobals();
	}
});

it('24 envía seguidores, likes y compartidos a la voz seleccionada', async () => {
	const { speakTextStream } = await import('@/lib/speechPipeline');
	const context = await import('@/context/AppSettingsContext');
	const settings = vi
		.spyOn(context, 'useAppSettings')
		.mockReturnValue({ settings: { voice_id: 'voz-elegida' } } as ReturnType<
			typeof context.useAppSettings
		>);
	vi.clearAllMocks();
	vi.stubGlobal('EventSource', FakeEventSource);
	const previous = FakeEventSource.instance;
	const { unmount } = render(<StreamChat />);
	try {
		await waitFor(() => expect(FakeEventSource.instance).not.toBe(previous));
		for (const source of ['tiktok_follow', 'tiktok_like', 'tiktok_share']) {
			FakeEventSource.instance.emit('reaction', {
				id: source,
				type: 'reaction',
				text: source,
				priority: 8,
				metadata: { source, voice_enabled: true },
			});
		}
		expect(speakTextStream).toHaveBeenCalledTimes(3);
		for (const [, options] of vi.mocked(speakTextStream).mock.calls) {
			expect(options?.fish?.voiceId).toBe('voz-elegida');
		}
	} finally {
		unmount();
		settings.mockRestore();
		vi.unstubAllGlobals();
	}
});

it('25 ordena regalos, seguidores, compartidos, chat y likes sin cortar la voz actual', async () => {
	const { speakTextStream } = await import('@/lib/speechPipeline');
	const { AudioQueueManager } = await import('@/lib/audioQueueSingleton');
	const queue = AudioQueueManager.getInstance();
	const player = new Audio();
	player.play = vi.fn().mockResolvedValue(undefined);
	const urls = vi.spyOn(URL, 'createObjectURL');
	const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
	queue.setAudioElement(player);
	vi.clearAllMocks();
	vi.stubGlobal('EventSource', FakeEventSource);
	const previous = FakeEventSource.instance;
	const { unmount } = render(<StreamChat />);
	try {
		await waitFor(() => expect(FakeEventSource.instance).not.toBe(previous));
		for (const source of [
			'actual',
			'tiktok_like',
			'chat',
			'tiktok_share',
			'tiktok_follow',
			'tiktok_gift',
		]) {
			const type = source.startsWith('tiktok') ? 'reaction' : 'speech';
			FakeEventSource.instance.emit(type, {
				id: source,
				type,
				text: source,
				priority: 8,
				metadata: { source, voice_enabled: true },
			});
			const priority = vi.mocked(speakTextStream).mock.lastCall?.[1]?.priority;
			urls.mockReturnValueOnce(`blob:${source}`);
			await queue.addToQueue(new Blob(), source, undefined, undefined, priority);
		}
		for (const id of [
			'actual',
			'tiktok_gift',
			'tiktok_follow',
			'tiktok_share',
			'chat',
			'tiktok_like',
		]) {
			expect(player.src).toBe(`blob:${id}`);
			player.dispatchEvent(new Event('ended'));
		}
	} finally {
		queue.setAudioElement(null);
		urls.mockRestore();
		revoke.mockRestore();
		unmount();
		vi.unstubAllGlobals();
	}
});

async function subscriptionPriorities(sources: string[]) {
	const { speakTextStream } = await import('@/lib/speechPipeline');
	const context = await import('@/context/AppSettingsContext');
	const settings = vi
		.spyOn(context, 'useAppSettings')
		.mockReturnValue({ settings: { voice_id: 'voz-elegida' } } as ReturnType<
			typeof context.useAppSettings
		>);
	vi.clearAllMocks();
	vi.stubGlobal('EventSource', FakeEventSource);
	const previous = FakeEventSource.instance;
	const { unmount } = render(<StreamChat />);
	try {
		await waitFor(() => expect(FakeEventSource.instance).not.toBe(previous));
		for (const source of sources) {
			FakeEventSource.instance.emit('reaction', {
				id: source,
				type: 'reaction',
				text: source,
				metadata: { source, voice_enabled: true },
			});
		}
		return vi.mocked(speakTextStream).mock.calls.map(([, options]) => ({
			voice: options?.fish?.voiceId,
			priority: options?.priority,
		}));
	} finally {
		unmount();
		settings.mockRestore();
		vi.unstubAllGlobals();
	}
}

it('TT-05D 25 usa la voz elegida al agradecer una suscripción', async () => {
	const calls = await subscriptionPriorities(['tiktok_subscription']);
	expect(calls).toHaveLength(1);
	expect(calls[0].voice).toBe('voz-elegida');
});

it('TT-05D 26 las suscripciones tienen prioridad sobre regalos', async () => {
	const calls = await subscriptionPriorities(['tiktok_gift', 'tiktok_subscription']);
	expect(calls.map((c) => c.priority)).toEqual([9, 10]);
});

it('TT-05D 27 los lotes de suscripciones tienen la máxima prioridad', async () => {
	const calls = await subscriptionPriorities(['tiktok_subscription', 'tiktok_subscription_batch']);
	expect(calls.map((c) => c.priority)).toEqual([10, 11]);
});

it('TT-05D 28 no interrumpe el audio actual y ordena los agradecimientos pendientes', async () => {
	const names = ['tiktok_gift', 'tiktok_subscription', 'tiktok_subscription_batch'];
	const calls = await subscriptionPriorities(names);
	const { AudioQueueManager } = await import('@/lib/audioQueueSingleton');
	const queue = AudioQueueManager.getInstance();
	const player = new Audio();
	player.play = vi.fn().mockResolvedValue(undefined);
	const urls = vi.spyOn(URL, 'createObjectURL');
	const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
	queue.setAudioElement(player);
	try {
		urls.mockReturnValueOnce('blob:actual');
		await queue.addToQueue(new Blob(), 'actual');
		for (const [index, source] of names.entries()) {
			urls.mockReturnValueOnce(`blob:${source}`);
			await queue.addToQueue(new Blob(), source, undefined, undefined, calls[index].priority);
		}
		expect(player.play).toHaveBeenCalledOnce();
		for (const id of [
			'actual',
			'tiktok_subscription_batch',
			'tiktok_subscription',
			'tiktok_gift',
		]) {
			expect(player.src).toBe(`blob:${id}`);
			player.dispatchEvent(new Event('ended'));
		}
	} finally {
		queue.setAudioElement(null);
		urls.mockRestore();
		revoke.mockRestore();
	}
});

it('TT-06 26 conserva las suscripciones al saturarse de reacciones sociales', async () => {
	const { speakTextStream } = await import('@/lib/speechPipeline');
	const { AudioQueueManager } = await import('@/lib/audioQueueSingleton');
	const queue = AudioQueueManager.getInstance();
	const player = new Audio();
	const played: string[] = [];
	player.play = vi.fn(async () => {
		played.push(player.src);
	});
	player.pause = vi.fn();
	const urls = vi.spyOn(URL, 'createObjectURL');
	const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
	queue.setAudioElement(player);
	vi.clearAllMocks();
	vi.stubGlobal('EventSource', FakeEventSource);
	const previous = FakeEventSource.instance;
	const { unmount } = render(<StreamChat />);
	try {
		await waitFor(() => expect(FakeEventSource.instance).not.toBe(previous));
		urls.mockReturnValueOnce('blob:actual');
		await queue.addToQueue(new Blob());
		for (let i = 0; i < 6; i++) {
			const source = i === 5 ? 'tiktok_subscription' : 'tiktok_like';
			FakeEventSource.instance.emit('reaction', {
				id: String(i),
				type: 'reaction',
				text: String(i),
				metadata: { source, voice_enabled: true },
			});
			const options = vi.mocked(speakTextStream).mock.lastCall?.[1];
			const kind = options?.tiktokReaction;
			urls.mockReturnValueOnce(`blob:${i}`);
			await queue.addToQueue(
				new Blob(),
				String(i),
				undefined,
				undefined,
				options?.priority,
				kind ? { kind, createdAt: performance.now() } : undefined,
			);
		}
		for (let i = 0; i < 6; i++) player.dispatchEvent(new Event('ended'));
		expect(played).toEqual(['blob:actual', 'blob:5', 'blob:0', 'blob:1', 'blob:2', 'blob:3']);
	} finally {
		queue.clearQueue();
		queue.setAudioElement(null);
		urls.mockRestore();
		revoke.mockRestore();
		unmount();
		vi.unstubAllGlobals();
	}
});

it('TT09 27 conserva el disparador de avatar y entrega el comentario una sola vez', async () => {
	vi.clearAllMocks();
	vi.stubGlobal('EventSource', FakeEventSource);
	const { vrmManager } = await import('@/lib/avatar/vrmManager');
	const previous = FakeEventSource.instance;
	const view = render(<StreamChat />);
	try {
		await waitFor(() => expect(FakeEventSource.instance).not.toBe(previous));
		const event = {
			id: 'm1',
			type: 'avatar_trigger',
			source: 'kick',
			trigger: 'chat_message',
			data: { user: 'Paz', message: 'Hola' },
		};
		act(() => {
			for (let i = 0; i < 2; i++) FakeEventSource.instance.emit('avatar_trigger', event);
		});
		expect(vrmManager.handleAvatarTrigger).toHaveBeenCalledExactlyOnceWith(event);
		expect(mocks.addMessage.mock.calls.filter(([m]) => m.type === 'viewer')).toEqual([
			[expect.objectContaining({ source: 'kick', user: 'Paz', content: 'Hola' })],
		]);
	} finally {
		view.unmount();
		vi.unstubAllGlobals();
	}
});
