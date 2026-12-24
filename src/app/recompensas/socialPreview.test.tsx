import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SocialEvents } from './SocialEvents';

const api = vi.hoisted(() => ({
	getSettings: vi.fn(),
	saveSettings: vi.fn(),
	previewSocial: vi.fn(),
}));
vi.mock('@/api/settings', () => api);
vi.mock('@/api/sandycore', () => api);
vi.mock('@/context/AppSettingsContext', () => ({ useAppSettings: () => ({ settings: {} }) }));
beforeEach(() => {
	vi.clearAllMocks();
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe = vi.fn();
			unobserve = vi.fn();
			disconnect = vi.fn();
		},
	);
	api.getSettings.mockResolvedValue({
		settings: {
			tiktok_social: {
				follow: { enabled: false, prompt: '', cooldown: 10 },
				share: { enabled: true, prompt: '', cooldown: 15 },
				like: { enabled: true, prompt: '', cooldown: 60, milestone: 500 },
			},
		},
	});
	api.previewSocial.mockResolvedValue({ text: '¡Gracias, Carlos!' });
});
afterEach(() => vi.unstubAllGlobals());
async function card(name: string) {
	const button = await screen.findByRole('button', { name });
	fireEvent.click(button);
	const section = button.closest('section');
	if (!section) throw new Error('Falta el evento');
	return within(section);
}

it('22 permite probar cada tarjeta incluso desactivada', async () => {
	render(<SocialEvents />);
	for (const name of ['Nuevos seguidores', 'Likes', 'Compartidos']) {
		expect((await card(name)).getByRole('button', { name: 'Probar reacción' })).toBeEnabled();
	}
});

async function open(name = 'Nuevos seguidores') {
	render(<SocialEvents />);
	const panel = await card(name);
	fireEvent.click(panel.getByRole('button', { name: 'Probar reacción' }));
	return within(await screen.findByRole('dialog'));
}

it('23 abre el diálogo del evento elegido', async () => {
	render(<SocialEvents />);
	for (const [name, title] of [
		['Nuevos seguidores', 'Nuevo seguidor'],
		['Likes', 'Hito de likes'],
		['Compartidos', 'Directo compartido'],
	]) {
		const panel = await card(name);
		fireEvent.click(panel.getByRole('button', { name: 'Probar reacción' }));
		const modal = await screen.findByRole('dialog', { name: title });
		expect(within(modal).getByText(/puede cobrar/)).toBeVisible();
		fireEvent.click(within(modal).getByRole('button', { name: 'Close' }));
	}
});

it('24 actualiza la vista previa con el nombre', async () => {
	const modal = await open('Compartidos');
	fireEvent.change(modal.getByLabelText('Nombre del espectador'), { target: { value: 'Mara' } });
	expect(modal.getByText('Mara ha compartido tu directo')).toBeVisible();
	expect(api.previewSocial).not.toHaveBeenCalled();
});

it('25 propone cuatro hitos a partir del borrador', async () => {
	render(<SocialEvents />);
	const panel = await card('Likes');
	fireEvent.change(panel.getByLabelText('Hito de likes'), { target: { value: '250' } });
	fireEvent.click(panel.getByText('Probar reacción'));
	const modal = within(await screen.findByRole('dialog'));
	for (const name of ['250', '500', '1.250', '2.500'])
		expect(modal.getByRole('button', { name })).toBeVisible();
});

it('26 actualiza el total y el próximo objetivo', async () => {
	const modal = await open('Likes');
	fireEvent.click(modal.getByRole('button', { name: '2.500' }));
	expect(modal.getByText('2.500 likes')).toBeVisible();
	expect(modal.getByText('Próxima meta: 3.000 likes')).toBeVisible();
});

it('27 muestra la generación y evita peticiones duplicadas', async () => {
	api.previewSocial.mockReturnValueOnce(new Promise(() => undefined));
	render(<SocialEvents />);
	const panel = await card('Nuevos seguidores');
	fireEvent.change(panel.getByLabelText('Instrucciones de Nuevos seguidores'), {
		target: { value: 'Saluda a {usuario}' },
	});
	fireEvent.click(panel.getByText('Probar reacción'));
	const modal = within(await screen.findByRole('dialog'));
	const submit = modal.getByRole('button', { name: 'Simular seguidor' });
	fireEvent.click(submit);
	fireEvent.click(submit);
	expect(modal.getByRole('button', { name: 'Generando reacción…' })).toBeDisabled();
	expect(api.previewSocial).toHaveBeenCalledOnce();
	expect(api.previewSocial.mock.calls[0][0]).toEqual({
		kind: 'follow',
		viewer: 'Carlos',
		prompt: 'Saluda a {usuario}',
	});
	expect(api.saveSettings).not.toHaveBeenCalled();
});

it('28 regenera con el mismo hito y descarta el resultado al cambiarlo', async () => {
	const modal = await open('Likes');
	fireEvent.click(modal.getByText('2.500'));
	fireEvent.click(modal.getByText('Simular hito'));
	await modal.findByText('¡Gracias, Carlos!');
	api.previewSocial.mockResolvedValueOnce({ text: '¡Otra meta!' });
	fireEvent.click(modal.getByText('Generar otra'));
	expect(await modal.findByText('¡Otra meta!')).toBeVisible();
	expect(api.previewSocial.mock.calls[0][0]).toEqual({
		kind: 'like',
		milestone: 500,
		multiplier: 5,
		prompt: '',
	});
	expect(api.previewSocial.mock.calls[1][0]).toEqual(api.previewSocial.mock.calls[0][0]);
	fireEvent.click(modal.getByText('500'));
	expect(modal.queryByText('¡Otra meta!')).not.toBeInTheDocument();
});
const voice = vi.hoisted(() => vi.fn());
vi.mock('@/api/fetchEdgeTts', () => ({ getVoiceEdge: voice }));
let player: HTMLAudioElement;
beforeEach(() => {
	player = document.createElement('audio');
	player.play = vi.fn().mockResolvedValue(undefined);
	player.pause = vi.fn();
	vi.stubGlobal('Audio', function MockAudio() {
		return player;
	});
	voice.mockResolvedValue(new Blob(['audio']));
	vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
	vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
	localStorage.setItem('sandy_edge_voice', 'es-ES-ElviraNeural');
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	localStorage.removeItem('sandy_edge_voice');
});

async function listen() {
	const modal = await open('Compartidos');
	fireEvent.click(modal.getByText('Simular compartido'));
	fireEvent.click(await modal.findByRole('button', { name: 'Reproducir voz' }));
	await waitFor(() => expect(player.play).toHaveBeenCalledOnce());
	return modal;
}

it('29 reproduce dos veces con una sola síntesis', async () => {
	const modal = await listen();
	fireEvent.ended(player);
	fireEvent.click(await modal.findByRole('button', { name: 'Reproducir voz' }));
	await waitFor(() => expect(player.play).toHaveBeenCalledTimes(2));
	expect(voice).toHaveBeenCalledOnce();
	expect(api.previewSocial).toHaveBeenCalledOnce();
});

it('30 detiene la voz y cancela una simulación pendiente al cerrar', async () => {
	const modal = await listen();
	fireEvent.click(modal.getByRole('button', { name: 'Close' }));
	expect(player.pause).toHaveBeenCalled();
	expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
	api.previewSocial.mockReturnValueOnce(new Promise(() => undefined));
	const panel = await card('Likes');
	fireEvent.click(panel.getByText('Probar reacción'));
	const next = within(await screen.findByRole('dialog'));
	fireEvent.click(next.getByText('Simular hito'));
	const signal = api.previewSocial.mock.calls[1][1];
	expect(signal.aborted).toBe(false);
	fireEvent.click(next.getByRole('button', { name: 'Close' }));
	expect(signal.aborted).toBe(true);
});
