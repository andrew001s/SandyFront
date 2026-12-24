import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import RecompensasPage from './page';

const api = vi.hoisted(() => ({
	getRewards: vi.fn(),
	getTikTokCatalog: vi.fn(),
	saveRewards: vi.fn(),
}));
vi.mock('@/api/sandycore', () => api);
vi.mock('@/containers/dashboard/DashboardShell', () => ({
	DashboardShell: ({ children }: { children: ReactNode }) => children,
}));
const rose = {
	platform: 'tiktok',
	reward_id: '5655',
	title: 'Rose',
	cost: 1,
	enabled: false,
	prompt: '',
	image_url: 'https://p16-webcast.tiktokcdn.com/rose.webp',
};
const lion = { ...rose, reward_id: '8', title: 'Lion', cost: 99, image_url: null };
beforeEach(() => {
	vi.resetAllMocks();
	api.getRewards.mockResolvedValue({ twitch: [], kick: [] });
	api.getTikTokCatalog.mockResolvedValue({ status: 'ready', gifts: [rose, lion] });
});

async function openTab(name = 'TikTok LIVE') {
	fireEvent.mouseDown(await screen.findByRole('tab', { name }), { button: 0 });
}

it('21 ofrece TikTok junto a Twitch y Kick sin cargar el catálogo al entrar', async () => {
	render(<RecompensasPage />);
	expect(await screen.findByRole('tab', { name: 'TikTok LIVE' })).toBeVisible();
	expect(api.getTikTokCatalog).not.toHaveBeenCalled();
});

it('22 muestra imagen, nombre y diamantes', async () => {
	render(<RecompensasPage />);
	await openTab();
	expect(await screen.findByText('Rose')).toBeVisible();
	expect(screen.getByRole('img', { name: 'Rose' })).toHaveAttribute('src', rose.image_url);
	expect(screen.getByText('1 diamante')).toBeVisible();
	expect(screen.getByText('99 diamantes')).toBeVisible();
});

it('23 busca por nombre en todo el catálogo, incluso fuera de la primera página', async () => {
	api.getTikTokCatalog.mockResolvedValue({
		status: 'ready',
		gifts: [
			...Array.from({ length: 25 }, (_, i) => ({ ...rose, reward_id: String(100 + i) })),
			lion,
		],
	});
	render(<RecompensasPage />);
	await openTab();
	const search = await screen.findByRole('searchbox', { name: 'Buscar regalo' });
	expect(screen.queryByText('Lion')).not.toBeInTheDocument();
	fireEvent.change(search, { target: { value: '  liON ' } });
	expect(screen.getByText('Lion')).toBeVisible();
	expect(screen.queryByText('Rose')).not.toBeInTheDocument();
});

it('24 guarda solo regalos editados, conserva la instrucción y permite desactivar', async () => {
	render(<RecompensasPage />);
	await openTab();
	const toggle = await screen.findByRole('switch', { name: 'Personalizar Rose' });
	fireEvent.click(toggle);
	fireEvent.change(screen.getByRole('textbox', { name: 'Instrucción para Rose' }), {
		target: { value: 'Canta' },
	});
	const save = screen.getByRole('button', { name: 'Guardar cambios' });
	fireEvent.click(save);
	await waitFor(() =>
		expect(api.saveRewards).toHaveBeenCalledWith([{ ...rose, enabled: true, prompt: 'Canta' }]),
	);
	await waitFor(() => expect(save).toBeEnabled());
	fireEvent.click(toggle);
	fireEvent.click(save);
	await waitFor(() =>
		expect(api.saveRewards).toHaveBeenLastCalledWith([
			{ ...rose, enabled: false, prompt: 'Canta' },
		]),
	);
});

it('25 indica carga, fallo, catálogo vacío y alternativa guardada', async () => {
	let fail!: (reason: Error) => void;
	api.getTikTokCatalog
		.mockReturnValueOnce(
			new Promise((_, reject) => {
				fail = reject;
			}),
		)
		.mockResolvedValueOnce({ status: 'ready', gifts: [] })
		.mockResolvedValueOnce({
			status: 'unavailable',
			gifts: [{ ...rose, enabled: true, prompt: 'Canta', cost: null }],
		});
	render(<RecompensasPage />);
	await openTab();
	const loading = await screen.findByRole('status', { name: 'Cargando regalos' });
	expect(loading.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
	expect(screen.queryByText('Cargando regalos…')).not.toBeInTheDocument();
	fail(new Error('sin conexión'));
	const retry = await screen.findByText('Reintentar');
	expect(loading).not.toBeInTheDocument();
	fireEvent.click(retry);
	expect(await screen.findByText('No hay regalos disponibles.')).toBeVisible();
	fireEvent.click(screen.getByText('Reintentar'));
	expect(await screen.findByDisplayValue('Canta')).toBeVisible();
	expect(screen.getByText(/Solo se muestran tus personalizaciones guardadas/)).toBeVisible();
});

it('26 mantiene independientes los canjes de Twitch, Kick y TikTok incluso con el mismo ID', async () => {
	const twitch = { ...lion, platform: 'twitch', title: 'Saluda' };
	const kick = { ...lion, platform: 'kick', title: 'Baila' };
	api.getRewards.mockResolvedValue({ twitch: [twitch], kick: [kick] });
	render(<RecompensasPage />);
	expect(await screen.findByText('Saluda')).toBeVisible();
	await openTab('Kick');
	expect(await screen.findByText('Baila')).toBeVisible();
	await openTab();
	fireEvent.click(await screen.findByRole('switch', { name: 'Personalizar Lion' }));
	await openTab('Twitch');
	expect(screen.getByRole('switch', { name: 'Personalizar Saluda' })).not.toBeChecked();
	fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
	await waitFor(() => expect(api.saveRewards).toHaveBeenCalledWith([{ ...lion, enabled: true }]));
});
