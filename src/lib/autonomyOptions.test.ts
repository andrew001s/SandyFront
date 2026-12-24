import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Autonomy } from './autonomy';
import { type Preferences, preferences } from './autonomyOptions';
it('08 conserva los tiempos anteriores', () =>
	expect(preferences()).toMatchObject({
		silence: 90,
		interval: 5,
		limit: 1,
		initiative: true,
		events: false,
	}));
it('09 restablece sin conservar eventos elegidos', () => {
	const changed = preferences({ interval: 30 });
	changed.triggers.push('raid');
	expect(preferences()).toMatchObject({ interval: 5, triggers: [] });
});
let s: Autonomy;
let n = 0;
const generate = vi.fn<ConstructorParameters<typeof Autonomy>[0]>(async () => `Tema ${++n}`);
const tick = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
beforeEach(() => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	s = new Autonomy(generate);
});
afterEach(() => {
	s.stop();
	vi.useRealTimers();
});
function start(options: Partial<Preferences> = {}, initiative = 50) {
	s.start({ enabled: true, running: true, initiative, options });
}
it('10 espera el silencio configurado', async () => {
	start({ silence: 15 });
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate).toHaveBeenCalledOnce();
});
it('11 ajusta la espera entre turnos', async () => {
	start({ silence: 15, interval: 1 });
	await tick(15);
	s.activity();
	await tick(59);
	expect(generate).toHaveBeenCalledOnce();
	await tick(1);
	expect(generate).toHaveBeenCalledTimes(2);
});
it('12 encadena hasta tres turnos', async () => {
	start({ silence: 15, interval: 1, limit: 3 });
	await tick(135);
	expect(generate).toHaveBeenCalledTimes(3);
});
it('13 no supera el máximo', async () => {
	start({ limit: 2 });
	await tick(2000);
	expect(generate).toHaveBeenCalledTimes(2);
});
it('14 la participación reinicia el contador', async () => {
	start({ silence: 15, interval: 1, limit: 2 });
	await tick(80);
	s.activity();
	await tick(130);
	expect(generate).toHaveBeenCalledTimes(4);
});
it('15 iniciativa alta mantiene el mínimo y la baja lo amplía', async () => {
	start({ silence: 20 }, 0);
	await tick(20);
	expect(generate).not.toHaveBeenCalled();
	await tick(90);
	expect(generate).toHaveBeenCalledOnce();
});
it('16 permite ignorar la iniciativa', async () => {
	start({ silence: 15, initiative: false }, 0);
	await tick(15);
	expect(generate).toHaveBeenCalledOnce();
});
it('17 cambia ajustes en directo sin perder el contador', async () => {
	start({ silence: 60 });
	await tick(10);
	start({ silence: 15 });
	await tick(15);
	expect(generate).toHaveBeenCalledOnce();
	start({ silence: 30 });
	await tick(500);
	expect(generate).toHaveBeenCalledOnce();
});
it('18 cambiar varias veces deja un temporizador', () => {
	start({ silence: 30 });
	start({ silence: 40 });
	start({ silence: 45 });
	expect(vi.getTimerCount()).toBe(1);
});
it('19 apaga la sesión pendiente', async () => {
	start({ limit: 3 });
	s.start({ running: true, enabled: false });
	await tick(1000);
	expect(generate).not.toHaveBeenCalled();
});
it('20 deshabilitar silencio no genera por tiempo', async () => {
	start({ idle: false });
	await tick(300);
	expect(generate).not.toHaveBeenCalled();
});
it('27 no repite temas recientes con distinta puntuación', async () => {
	const say = vi.fn();
	s = new Autonomy(generate, say);
	generate.mockResolvedValueOnce('¿Juegas?').mockResolvedValueOnce('juegas!');
	start({ interval: 1, silence: 15, limit: 2 });
	await tick(200);
	expect(say).toHaveBeenCalledOnce();
});
function eventStart(trigger: string) {
	start({ silence: 15, interval: 1, idle: false, events: true, triggers: [trigger] });
}
it('28 usa follow durante una pausa', async () => {
	eventStart('follow');
	s.event('id', 'follow', Date.now());
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate.mock.calls[0]?.[1]).toBe('follow');
});

it('29 usa subscribe durante una pausa', async () => {
	eventStart('subscribe');
	s.event('id', 'subscription_message', Date.now());
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate.mock.calls[0]?.[1]).toBe('subscribe');
});

it('30 usa sub_gift durante una pausa', async () => {
	eventStart('sub_gift');
	s.event('id', 'sub_gift', Date.now());
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate.mock.calls[0]?.[1]).toBe('sub_gift');
});

it('31 usa raid durante una pausa', async () => {
	eventStart('raid');
	s.event('id', 'raid', Date.now());
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate.mock.calls[0]?.[1]).toBe('raid');
});

it('32 usa cheer durante una pausa', async () => {
	eventStart('cheer');
	s.event('id', 'cheer', Date.now());
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate.mock.calls[0]?.[1]).toBe('cheer');
});

it('33 usa channel_point_reward durante una pausa', async () => {
	eventStart('channel_point_reward');
	s.event('id', 'channel_point_reward', Date.now());
	await tick(14);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate.mock.calls[0]?.[1]).toBe('channel_point_reward');
});
it('34 ignora eventos desmarcados incluso al cambiar ajustes', async () => {
	eventStart('raid');
	s.event('one', 'raid', Date.now());
	eventStart('follow');
	s.event('two', 'cheer', Date.now());
	await tick(100);
	expect(generate).not.toHaveBeenCalled();
});
it('35 conserva el más reciente sin reutilizar identificadores', async () => {
	start({ idle: false, events: true, silence: 15, interval: 1, triggers: ['follow', 'raid'] });
	s.event('a', 'follow', Date.now());
	await tick(1);
	s.event('b', 'raid', Date.now());
	await tick(15);
	expect(generate.mock.calls[0][1]).toBe('raid');
	s.event('b', 'raid', Date.now());
	await tick(100);
	expect(generate).toHaveBeenCalledOnce();
});
it('36 descarta a los diez minutos también durante la espera', async () => {
	eventStart('raid');
	s.event('a', 'raid', Date.now() - 590000);
	await tick(15);
	expect(generate).not.toHaveBeenCalled();
});
it('38 la respuesta a un evento termina antes del comentario', async () => {
	eventStart('raid');
	const done = s.busy();
	s.event('evt', 'raid', Date.now());
	await tick(30);
	expect(generate).not.toHaveBeenCalled();
	done();
	await tick(15);
	expect(generate).toHaveBeenCalledOnce();
});
