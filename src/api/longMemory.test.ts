import { expect, it, vi } from 'vitest';
import { backendClient } from './backendClient';
import { fetchLocalAiContext } from './localAiContext';
vi.mock('./backendClient', () => ({
	backendClient: {
		post: vi.fn(async () => ({ data: { context: { system_prompt: 'Recuerdo' } } })),
		get: vi.fn(async () => ({ data: {} })),
	},
}));
it('envía texto de voz para memoria solo cuando se solicita', async () => {
	await fetchLocalAiContext();
	expect(backendClient.post).not.toHaveBeenCalled();
	const data = await fetchLocalAiContext(undefined, 'Mi juego favorito es Zelda');
	expect(data.systemPrompt).toBe('Recuerdo');
	expect(backendClient.post).toHaveBeenCalledWith(
		'/ai/local/context',
		{ message: 'Mi juego favorito es Zelda', source: 'microphone' },
		{ signal: undefined },
	);
});
