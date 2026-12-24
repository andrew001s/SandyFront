import { expect, it, vi } from 'vitest';
import { AudioQueueManager } from './audioQueueSingleton';

it('prioriza regalos pendientes en orden sin cortar la voz actual', async () => {
	const queue = AudioQueueManager.getInstance();
	const player = new Audio();
	player.play = vi.fn().mockResolvedValue(undefined);
	const urls = vi.spyOn(URL, 'createObjectURL');
	const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
	queue.setAudioElement(player);
	async function add(id: string, priority: number) {
		urls.mockReturnValueOnce(`blob:${id}`);
		await queue.addToQueue(new Blob(), id, undefined, undefined, priority);
	}
	try {
		await add('actual', 6);
		await add('chat', 6);
		await add('regalo1', 8);
		await add('regalo2', 8);
		for (const id of ['actual', 'regalo1', 'regalo2', 'chat']) {
			expect(player.src).toBe(`blob:${id}`);
			player.dispatchEvent(new Event('ended'));
		}
	} finally {
		queue.setAudioElement(null);
		urls.mockRestore();
		revoke.mockRestore();
	}
});
