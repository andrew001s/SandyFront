import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import RecompensasPage from './page';

const api = vi.hoisted(() => ({
	getRewards: vi.fn(),
	getTikTokCatalog: vi.fn(),
	saveRewards: vi.fn(),
	previewGift: vi.fn(),
}));
vi.mock('@/api/sandycore', () => api);
vi.mock('@/containers/dashboard/DashboardShell', () => ({
	DashboardShell: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/context/AppSettingsContext', () => ({ useAppSettings: () => ({ settings: {} }) }));
const rose = {
	platform: 'tiktok',
	reward_id: '5655',
	title: 'Rose',
	cost: 5,
	enabled: true,
	prompt: 'Rima',
};
beforeEach(() => {
	vi.clearAllMocks();
	api.getRewards.mockResolvedValue({ twitch: [], kick: [] });
	api.getTikTokCatalog.mockResolvedValue({ status: 'ready', gifts: [rose] });
	api.previewGift.mockResolvedValue({ text: '¡Gracias, Carlos!', diamonds: 5, intensity: 30 });
});
async function card() {
	render(<RecompensasPage />);
	fireEvent.mouseDown(await screen.findByRole('tab', { name: 'TikTok LIVE' }), { button: 0 });
	return screen.findByRole('button', { name: 'Probar reacción' });
}
it('17 ofrece la prueba en la tarjeta', async () => {
	expect(await card()).toBeEnabled();
});

async function open() {
	fireEvent.click(await card());
	return within(await screen.findByRole('dialog'));
}
it('18 abre la simulación del regalo seleccionado', async () => {
	const modal = await open();
	expect(modal.getByText('Rose')).toBeVisible();
	expect(modal.getByText(/no consume diamantes/i)).toBeVisible();
});

it('19 permite cambiar el nombre', async () => {
	const modal = await open();
	const input = modal.getByLabelText('Nombre del espectador');
	fireEvent.change(input, { target: { value: 'Ana' } });
	expect(input).toHaveValue('Ana');
});

it('20 permite seleccionar un combo', async () => {
	const modal = await open();
	const button = modal.getByRole('button', { name: '10' });
	fireEvent.click(button);
	expect(button).toHaveAttribute('aria-pressed', 'true');
	expect(modal.getByRole('button', { name: '1' })).toHaveAttribute('aria-pressed', 'false');
});

it('21 actualiza el valor y la intensidad sin consultar la IA', async () => {
	const modal = await open();
	expect(modal.getByText('5 diamantes')).toBeVisible();
	expect(modal.getByText('30%')).toBeVisible();
	fireEvent.click(modal.getByRole('button', { name: '50' }));
	expect(modal.getByText('250 diamantes')).toBeVisible();
	expect(modal.getByText('75%')).toBeVisible();
	expect(api.previewGift).not.toHaveBeenCalled();
});

it('22 muestra la generación de la reacción', async () => {
	api.previewGift.mockReturnValueOnce(new Promise(() => undefined));
	const modal = await open();
	fireEvent.click(modal.getByText('Simular regalo'));
	expect(modal.getByText('Generando reacción…')).toBeVisible();
	expect(modal.getByRole('button', { name: 'Generando reacción…' })).toHaveAttribute(
		'aria-busy',
		'true',
	);
});

it('23 usa el borrador sin guardarlo y muestra la respuesta', async () => {
	const button = await card();
	fireEvent.change(screen.getByRole('textbox', { name: 'Instrucción para Rose' }), {
		target: { value: 'Haz una rima corta' },
	});
	fireEvent.click(button);
	const modal = within(await screen.findByRole('dialog'));
	fireEvent.click(modal.getByText('Simular regalo'));
	expect(await modal.findByText('¡Gracias, Carlos!')).toBeVisible();
	expect(api.previewGift.mock.calls[0][0]).toEqual({
		viewer: 'Carlos',
		count: 1,
		gift: 'Rose',
		cost: 5,
		enabled: true,
		prompt: 'Haz una rima corta',
	});
	expect(api.saveRewards).not.toHaveBeenCalled();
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
async function play() {
	const modal = await open();
	fireEvent.click(modal.getByText('Simular regalo'));
	fireEvent.click(await modal.findByRole('button', { name: 'Reproducir voz' }));
	await waitFor(() => expect(player.play).toHaveBeenCalledOnce());
	return modal;
}
it('24 reproduce en un audio privado con la voz seleccionada', async () => {
	await play();
	expect(voice.mock.calls[0][0]).toBe('¡Gracias, Carlos!');
	expect(voice.mock.calls[0][1].voice).toBe('es-ES-ElviraNeural');
});

it('25 repite el audio sin volver a generar texto ni voz', async () => {
	const modal = await play();
	fireEvent.ended(player);
	fireEvent.click(await modal.findByRole('button', { name: 'Reproducir voz' }));
	await waitFor(() => expect(player.play).toHaveBeenCalledTimes(2));
	expect(api.previewGift).toHaveBeenCalledOnce();
	expect(voice).toHaveBeenCalledOnce();
});

it('26 genera otra respuesta con los mismos datos', async () => {
	const modal = await open();
	fireEvent.click(modal.getByText('Simular regalo'));
	api.previewGift.mockResolvedValueOnce({ text: '¡Otra rosa!' });
	fireEvent.click(await modal.findByText('Generar otra'));
	expect(await modal.findByText('¡Otra rosa!')).toBeVisible();
	expect(api.previewGift.mock.calls[1][0]).toEqual(api.previewGift.mock.calls[0][0]);
});

it('27 al cerrar detiene la voz y libera el audio', async () => {
	const modal = await play();
	fireEvent.click(modal.getByRole('button', { name: 'Close' }));
	await waitFor(() => expect(player.pause).toHaveBeenCalled());
	expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
	expect(voice.mock.calls[0][2].signal.aborted).toBe(true);
});

it('28 evita solicitudes duplicadas y cancela una generación pendiente al cerrar', async () => {
	api.previewGift.mockReturnValueOnce(new Promise(() => undefined));
	const modal = await open();
	const button = modal.getByText('Simular regalo');
	fireEvent.click(button);
	fireEvent.click(button);
	expect(api.previewGift).toHaveBeenCalledOnce();
	fireEvent.click(modal.getByRole('button', { name: 'Close' }));
	await waitFor(() => expect(api.previewGift.mock.calls[0][1]?.aborted).toBe(true));
});
