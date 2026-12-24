import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AudioQueueManager } from './audioQueueSingleton';
import { singleChunkStream, speakTextStream } from './speechPipeline';

vi.mock('@/api/fetchEdgeTts', () => ({ getVoiceEdge: async () => new Blob(['audio']) }));
const queue = AudioQueueManager.getInstance();
let player: HTMLAudioElement;
const played: string[] = [];
let now = 100;
beforeEach(() => {
	now = 100;
	played.length = 0;
	player = new Audio();
	player.pause = vi.fn();
	player.play = vi.fn(async () => {
		played.push(player.src);
	});
	vi.spyOn(performance, 'now').mockImplementation(() => now);
	vi.spyOn(URL, 'createObjectURL');
	vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
	queue.setAudioElement(player);
});
afterEach(() => {
	queue.clearQueue();
	queue.setAudioElement(null);
	vi.restoreAllMocks();
});
async function add(id: string, priority = 8, tiktokReaction?: 'social' | 'support') {
	vi.mocked(URL.createObjectURL).mockReturnValueOnce(`blob:${id}`);
	await speakTextStream(singleChunkStream(id), { provider: 'edge_tts', priority, tiktokReaction });
}
function finish() {
	player.dispatchEvent(new Event('ended'));
}

it('25 deja solo cinco reacciones TikTok en espera', async () => {
	await add('hablando');
	for (const name of ['alfa', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf'])
		await add(name, 8, 'social');
	for (let i = 0; i < 6; i++) finish();
	expect(played).toHaveLength(6);
});

it('27 al reproducir descarta solo los eventos sociales con más de treinta segundos', async () => {
	await add('principal');
	await add('antigua', 8, 'social');
	await add('regalo', 9, 'support');
	now += 1;
	await add('reciente', 7, 'social');
	now += 30000;
	finish();
	finish();
	finish();
	expect(played).toEqual(['blob:principal', 'blob:regalo', 'blob:reciente']);
});

it('28 mantiene el audio actual ante una ráfaga', async () => {
	await add('primero', 5, 'social');
	for (const name of ['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis'])
		await add(name, 11, 'support');
	expect(player.pause).not.toHaveBeenCalled();
	expect(played).toEqual(['blob:primero']);
	finish();
	expect(played[1]).toBe('blob:uno');
});

it('29 no descarta al usuario ni a otras plataformas', async () => {
	await add('locución');
	await add('usuario', 6);
	await add('Twitch', 8);
	for (const name of ['azul', 'rojo', 'verde', 'negro', 'gris', 'rosa'])
		await add(name, 10, 'support');
	now += 60000;
	for (let i = 0; i < 8; i++) finish();
	expect(played.slice(-2)).toEqual(['blob:Twitch', 'blob:usuario']);
});

it('30 libera las URL al expulsar y caducar', async () => {
	await add('en curso');
	await add('desplazada', 5, 'social');
	for (const name of ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'])
		await add(name, 7, 'social');
	expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:desplazada');
	now += 30001;
	finish();
	expect(URL.revokeObjectURL).toHaveBeenCalledTimes(7);
	expect(played).toHaveLength(1);
});

it('TT09 20 serializa voces de los cuatro chats sin interrumpir la anterior', async () => {
	const { speechDeduplicator } = await import('./speechDeduplicator');
	speechDeduplicator.clear();
	const sources = ['Twitch', 'Kick', 'TikTok', 'YouTube'];
	for (const source of sources) await add(source, 6);
	expect(played).toEqual(['blob:Twitch']);
	for (let i = 1; i < 4; i++) {
		finish();
		expect(played).toHaveLength(i + 1);
	}
	expect(player.pause).not.toHaveBeenCalled();
	expect(played).toEqual(sources.map((s) => `blob:${s}`));
});
