import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Autonomy } from './autonomy';
const generate = vi.fn<ConstructorParameters<typeof Autonomy>[0]>(async () => 'Hola');
let session: Autonomy;
beforeEach(() => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	session = new Autonomy(generate);
});
afterEach(() => {
	vi.useRealTimers();
});
const tick = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);
it('01 inicia apagado', async () => {
	session.start({ running: true });
	await tick(600);
	expect(generate).not.toHaveBeenCalled();
});
it('02 solo programa con servicio activo', () => {
	session.start({ enabled: true, running: false });
	expect(vi.getTimerCount()).toBe(0);
	session.start({ enabled: true, running: true });
	expect(vi.getTimerCount()).toBe(1);
});
function start() {
	session.start({ enabled: true, running: true });
}
it('03 espera 90 segundos de silencio', async () => {
	start();
	await tick(89);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate).toHaveBeenCalledTimes(1);
});
it('04 reinicia al detectar actividad', async () => {
	start();
	await tick(80);
	session.activity();
	await tick(89);
	expect(generate).not.toHaveBeenCalled();
});
it('05 respeta cinco minutos entre turnos espontáneos', async () => {
	start();
	await tick(90);
	session.activity();
	await tick(299);
	expect(generate).toHaveBeenCalledTimes(1);
});
it('06 no insiste sin respuesta', async () => {
	start();
	await tick(1800);
	expect(generate).toHaveBeenCalledTimes(1);
});
it('07 retoma al recibir actividad', async () => {
	start();
	await tick(90);
	session.activity();
	await tick(300);
	expect(generate).toHaveBeenCalledTimes(2);
});
it('08 una iniciativa baja espera más y la alta respeta el mínimo', async () => {
	session.start({ enabled: true, running: true, initiative: 10 });
	await tick(90);
	expect(generate).not.toHaveBeenCalled();
	await tick(90);
	expect(generate).toHaveBeenCalledTimes(1);
});
it('09 detiene el temporizador', async () => {
	start();
	session.stop();
	session.activity();
	await tick(300);
	expect(generate).not.toHaveBeenCalled();
});
it('10 iniciar dos veces no duplica ni rearma el turno', async () => {
	start();
	start();
	await tick(90);
	start();
	await tick(500);
	expect(generate).toHaveBeenCalledTimes(1);
});
it('18 no publica dos veces la misma frase', async () => {
	const say = vi.fn();
	session = new Autonomy(generate, say);
	start();
	await tick(90);
	session.activity();
	await tick(300);
	expect(say).toHaveBeenCalledTimes(1);
});
it('21 mientras habla el streamer no interviene', async () => {
	start();
	const end = session.busy();
	await tick(140);
	expect(generate).not.toHaveBeenCalled();
	end();
	await tick(90);
	expect(generate).toHaveBeenCalledTimes(1);
});
it('22 evita solapar audio en reproducción', async () => {
	session = new Autonomy(generate, undefined, () => true);
	start();
	await tick(90);
	expect(generate).not.toHaveBeenCalled();
});
it('23 espera a que terminen todas las respuestas', async () => {
	start();
	const a = session.busy();
	const b = session.busy();
	a();
	await tick(180);
	expect(generate).not.toHaveBeenCalled();
	b();
	await tick(90);
	expect(generate).toHaveBeenCalledOnce();
});
it('24 cancela la generación al detectar voz', async () => {
	generate.mockImplementationOnce(() => new Promise(vi.fn()));
	start();
	vi.advanceTimersByTime(90000);
	session.activity();
	expect(generate.mock.calls[0][0].aborted).toBe(true);
});
it('25 corta audio autónomo al detectar voz', async () => {
	const interrupt = vi.fn();
	session = new Autonomy(
		generate,
		async () => undefined,
		() => false,
		interrupt,
	);
	start();
	await tick(90);
	session.activity();
	expect(interrupt).toHaveBeenCalledOnce();
});
import { beginConversation, watchActivity } from './conversationActivity';
it('26 la respuesta del chat tiene prioridad', async () => {
	const off = watchActivity(session);
	start();
	await tick(90);
	const done = beginConversation();
	expect(generate.mock.calls[0][0].aborted).toBe(true);
	await tick(500);
	expect(generate).toHaveBeenCalledOnce();
	done();
	off();
});
import { streamActivity } from './conversationActivity';
it('27 un evento del directo cancela el turno', async () => {
	const off = watchActivity(session);
	start();
	await tick(90);
	streamActivity('speech');
	expect(generate.mock.calls[0][0].aborted).toBe(true);
	off();
});
it('28 descarta una respuesta tardía tras cancelar', async () => {
	const say = vi.fn();
	let resolve: (s: string) => void = vi.fn();
	session = new Autonomy(
		() =>
			new Promise((r) => {
				resolve = r;
			}),
		say,
	);
	start();
	vi.advanceTimersByTime(90000);
	session.activity();
	resolve('Tarde');
	await tick(1);
	expect(say).not.toHaveBeenCalled();
});
it('35 no reintenta solo tras un fallo de IA y se recupera con actividad', async () => {
	generate.mockRejectedValueOnce(new Error('offline'));
	start();
	await tick(1200);
	expect(generate).toHaveBeenCalledOnce();
	session.activity();
	await tick(90);
	expect(generate).toHaveBeenCalledTimes(2);
});
it('38 desactivar cancela el turno en curso', async () => {
	start();
	await tick(90);
	session.start({ running: true, enabled: false });
	expect(generate.mock.calls[0][0].aborted).toBe(true);
});
it('22 el silencio cuenta desde el final del audio y el audio propio no rearma', async () => {
	start();
	await tick(85);
	session.audioFinished();
	await tick(89);
	expect(generate).not.toHaveBeenCalled();
	await tick(1);
	expect(generate).toHaveBeenCalledOnce();
	session.audioFinished();
	await tick(500);
	expect(generate).toHaveBeenCalledOnce();
});
it('05 mide el mínimo desde la intervención aunque la IA tarde', async () => {
	generate.mockImplementationOnce(
		() => new Promise((resolve) => setTimeout(() => resolve('Una idea'), 20000)),
	);
	start();
	await tick(110);
	session.activity();
	await tick(285);
	expect(generate).toHaveBeenCalledOnce();
});
