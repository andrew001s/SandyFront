import { getStoredLocalAiMode } from '@/lib/local-ai-config';
import { streamLocalBrowserAi } from '@/lib/localBrowserAi';
import { beforeEach, expect, it, vi } from 'vitest';
import { streamAiResponse } from './aiResponse';
import { backendClient } from './backendClient';
import { streamLocalCompletion } from './localAi';
vi.mock('./backendClient', () => ({
	backendClient: {
		post: vi.fn(async () => ({ data: { context: { system_prompt: 'Una pausa' } } })),
		get: vi.fn(async () => ({ data: { context: { system_prompt: 'Otro' } } })),
	},
}));
vi.mock('@/lib/local-ai-config', () => ({
	getStoredLocalAiMode: vi.fn(() => 'webgpu'),
	resolveLocalAiSettings: () => ({ baseUrl: 'http://localhost' }),
}));
vi.mock('@/lib/localBrowserAi', () => ({
	streamLocalBrowserAi: vi.fn(async function* () {
		yield 'Hola';
	}),
}));
vi.mock('./localAi', () => ({
	streamLocalCompletion: vi.fn(async function* () {
		yield 'Hola';
	}),
	createLocalAiObservabilityContext: vi.fn(),
}));
vi.mock('./localOrders', () => ({ classifyLocalMessage: vi.fn(), executeLocalOrder: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
async function local() {
	let text = '';
	for await (const part of streamAiResponse({
		provider: 'local',
		source: 'autonomous',
		message: 'Habla de seguidores',
		local: { baseUrl: 'http://localhost', model: 'test' },
	}))
		text += part;
	return text;
}
it('30 WebGPU genera una vez con contexto autónomo', async () => {
	expect(await local()).toBe('Hola');
	expect(backendClient.post).toHaveBeenCalledWith(
		'/ai/local/context',
		expect.objectContaining({ source: 'autonomous' }),
		expect.anything(),
	);
	expect(streamLocalBrowserAi).toHaveBeenCalledOnce();
});
it('31 Ollama y LM Studio usan directamente la generación', async () => {
	vi.mocked(getStoredLocalAiMode).mockReturnValue('api');
	expect(await local()).toBe('Hola');
	expect(streamLocalCompletion).toHaveBeenCalledWith(
		expect.anything(),
		expect.objectContaining({ systemPrompt: 'Una pausa' }),
	);
});
import { speakTextStream } from '@/lib/speechPipeline';
import { createAutonomousTurn } from './autonomousTurn';
vi.mock('@/lib/speechPipeline', () => ({
	singleChunkStream: (text: string) => [text],
	speakTextStream: vi.fn(async () => 'Hola'),
}));
vi.mock('@/lib/audioQueueSingleton', () => ({
	AudioQueueManager: { getInstance: () => ({ isSpeechActive: () => false, clearQueue: vi.fn() }) },
}));
it('32 usa el flujo de voz y subtítulos existente', async () => {
	vi.useFakeTimers();
	try {
		const show = vi.fn();
		const s = createAutonomousTurn({ ai_provider: 'local' }, show);
		s.start({ enabled: true, running: true });
		await vi.advanceTimersByTimeAsync(90000);
		expect(speakTextStream).toHaveBeenCalledWith(
			['Hola'],
			expect.objectContaining({ signal: expect.any(AbortSignal) }),
		);
		expect(show).toHaveBeenCalledWith('Hola');
	} finally {
		vi.useRealTimers();
	}
});
import { useAutonomy } from '@/hooks/useAutonomy';
import { markServiceStarted, stopServiceRuntime } from '@/lib/serviceRuntime';
import { act, renderHook } from '@testing-library/react';
vi.mock('@/context/MessagesContext', () => ({ useMessages: () => ({ addMessage: vi.fn() }) }));
vi.mock('@/context/AppSettingsContext', () => ({
	useAppSettings: () => ({ settings: { ai_provider: 'local', smart_chat: { autonomy: true } } }),
}));
vi.mock('@/lib/vtsLipSync', () => ({ stopVtsLipSync: vi.fn() }));
vi.mock('@/api/sandycore', () => ({ getServiceStatus: async () => ({ running: true }) }));
it('34 el dashboard no sondea a la IA ni interviene con servicios parados', async () => {
	vi.useFakeTimers();
	const hook = renderHook(() => useAutonomy());
	try {
		await act(() => vi.advanceTimersByTimeAsync(300000));
		expect(backendClient.post).not.toHaveBeenCalled();
		act(() => markServiceStarted());
		await act(() => vi.advanceTimersByTimeAsync(89999));
		expect(backendClient.post).not.toHaveBeenCalled();
		await act(() => vi.advanceTimersByTimeAsync(600000));
		expect(backendClient.post).toHaveBeenCalledOnce();
	} finally {
		hook.unmount();
		stopServiceRuntime();
		vi.useRealTimers();
	}
});
it('40 la intervención no requiere un plan de pago', async () => {
	vi.useFakeTimers();
	try {
		for (const plan of ['free', 'plus']) {
			const show = vi.fn();
			const settings = { ai_provider: 'local' as const, plan };
			const session = createAutonomousTurn(settings, show);
			session.start({ enabled: true, running: true });
			await vi.advanceTimersByTimeAsync(90000);
			expect(show).toHaveBeenCalledOnce();
			session.stop();
		}
	} finally {
		vi.useRealTimers();
	}
});
it('32 usa el ajuste de voz vigente cuando va a publicar', async () => {
	vi.useFakeTimers();
	try {
		const show = vi.fn();
		const session = createAutonomousTurn({ ai_provider: 'local' }, show, undefined, () => ({
			ai_provider: 'local',
			feature_flags: { voice_replies: false } as import('@/lib/feature-flags').FeatureFlags,
		}));
		session.start({ enabled: true, running: true });
		await vi.advanceTimersByTimeAsync(90000);
		expect(show).toHaveBeenCalledOnce();
		expect(speakTextStream).not.toHaveBeenCalled();
	} finally {
		vi.useRealTimers();
	}
});
it('envía solo la categoría al contexto local', async () => {
	for await (const part of streamAiResponse({
		provider: 'local',
		source: 'autonomous',
		message: 'Pausa',
		event: 'raid',
		local: { baseUrl: 'http://localhost' },
	}))
		expect(part).toBe('Hola');
	expect(backendClient.post).toHaveBeenCalledWith(
		'/ai/local/context',
		{ source: 'autonomous', event: 'raid', message: '' },
		expect.anything(),
	);
});
it('transmite el evento por el flujo externo', async () => {
	const spy = vi
		.spyOn(await import('./streamGemini'), 'streamResponseGemini')
		.mockImplementation(async function* () {
			yield 'hola';
		});
	try {
		for await (const part of streamAiResponse({
			provider: 'gemini',
			source: 'autonomous',
			message: 'Pausa',
			event: 'raid',
		}))
			expect(part).toBe('hola');
		expect(spy.mock.calls[0][4]).toBe('raid');
	} finally {
		spy.mockRestore();
	}
});
import { streamActivity, watchActivity } from '@/lib/conversationActivity';
it('recibe el disparador sin reenviar los datos del usuario', async () => {
	vi.useFakeTimers();
	const session = createAutonomousTurn({ ai_provider: 'local' }, vi.fn());
	const stop = watchActivity(session);
	try {
		session.start({
			running: true,
			enabled: true,
			options: { idle: false, events: true, triggers: ['raid'] },
		});
		streamActivity('avatar_trigger', {
			trigger: 'raid',
			id: 'a',
			timestamp: new Date().toISOString(),
		});
		await vi.advanceTimersByTimeAsync(90000);
		expect(backendClient.post).toHaveBeenCalledWith(
			'/ai/local/context',
			expect.objectContaining({ event: 'raid' }),
			expect.anything(),
		);
	} finally {
		session.stop();
		stop();
		vi.useRealTimers();
	}
});
it('aplica los ajustes guardados al dashboard activo', async () => {
	const { useAppSettings } = await import('@/context/AppSettingsContext');
	const spy = vi.spyOn(await import('@/context/AppSettingsContext'), 'useAppSettings');
	const settings = {
		ai_provider: 'local' as const,
		smart_chat: { autonomy: true, options: { silence: 60 } },
	};
	spy.mockReturnValue({ ...useAppSettings(), settings });
	vi.useFakeTimers();
	const hook = renderHook(() => useAutonomy());
	try {
		act(() => markServiceStarted());
		spy.mockReturnValue({
			...useAppSettings(),
			settings: { ...settings, smart_chat: { autonomy: true, options: { silence: 15 } } },
		});
		hook.rerender();
		await act(() => vi.advanceTimersByTimeAsync(15000));
		expect(backendClient.post).toHaveBeenCalledOnce();
	} finally {
		hook.unmount();
		stopServiceRuntime();
		vi.useRealTimers();
		spy.mockRestore();
	}
});
