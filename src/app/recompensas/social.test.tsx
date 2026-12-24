import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import RecompensasPage from './page';

const api = vi.hoisted(() => ({
	getRewards: vi.fn(),
	getSettings: vi.fn(),
	saveSettings: vi.fn(),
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

vi.mock('@/api/settings', () => api);
const defaults = {
	follow: { enabled: true, cooldown: 10, prompt: '' },
	like: { enabled: true, cooldown: 60, prompt: '', milestone: 1000 },
	share: { enabled: true, cooldown: 15, prompt: '' },
};
beforeEach(() => {
	api.getSettings.mockResolvedValue({ settings: { tiktok_social: defaults } });
});
async function social() {
	render(<RecompensasPage />);
	await openTab();
	await screen.findByText('Rose');
	await openTab('Eventos sociales');
}

it('25 alterna entre regalos y eventos sociales', async () => {
	await social();
	expect(screen.getByRole('tab', { name: 'Eventos sociales' })).toHaveAttribute(
		'aria-selected',
		'true',
	);
	expect(screen.queryByText('Rose')).not.toBeInTheDocument();
	await openTab('Regalos');
	expect(screen.getByText('Rose')).toBeVisible();
});

it('26 despliega y pliega cada tarjeta', async () => {
	await social();
	for (const name of ['Nuevos seguidores', 'Likes', 'Compartidos']) {
		const card = await screen.findByRole('button', { name });
		fireEvent.click(card);
		expect(card).toHaveAttribute('aria-expanded', 'true');
		fireEvent.click(card);
		expect(card).toHaveAttribute('aria-expanded', 'false');
	}
});

it('27 cambia los interruptores por separado', async () => {
	api.getSettings.mockResolvedValue({
		settings: { tiktok_social: { ...defaults, share: { ...defaults.share, enabled: false } } },
	});
	await social();
	const follow = await screen.findByRole('switch', { name: 'Nuevos seguidores' });
	const share = screen.getByRole('switch', { name: 'Compartidos' });
	expect(share).not.toBeChecked();
	fireEvent.click(follow);
	fireEvent.click(share);
	expect(share).toBeChecked();
	expect(follow).not.toBeChecked();
	expect(screen.getByRole('switch', { name: 'Likes' })).toBeChecked();
});

it('28 valida frecuencias y objetivo', async () => {
	await social();
	fireEvent.click(await screen.findByRole('button', { name: 'Likes' }));
	const wait = screen.getByLabelText('Espera de Likes en segundos');
	const goal = screen.getByLabelText('Hito de likes');
	for (const [input, bad, good] of [
		[wait, '9', '10'],
		[goal, '100001', '250'],
	] as const) {
		fireEvent.change(input, { target: { value: bad } });
		expect(input).toBeInvalid();
		fireEvent.change(input, { target: { value: good } });
		expect(input).toBeValid();
		expect(input).toHaveValue(Number(good));
	}
});

it('29 inserta variables en la posición del cursor', async () => {
	await social();
	fireEvent.click(await screen.findByRole('button', { name: 'Likes' }));
	const input = screen.getByLabelText('Instrucciones de Likes') as HTMLTextAreaElement;
	fireEvent.change(input, { target: { value: 'Meta: !' } });
	input.setSelectionRange(6, 6);
	fireEvent.click(screen.getByText('{siguiente_meta}'));
	expect(input).toHaveValue('Meta: {siguiente_meta}!');
	expect(screen.getByText('{likes}')).toBeInTheDocument();
	fireEvent.click(screen.getByRole('button', { name: 'Compartidos' }));
	const share = screen.getByLabelText('Instrucciones de Compartidos');
	const section = share.closest('section');
	if (!section) throw new Error('Falta la tarjeta de compartidos');
	fireEvent.click(within(section).getByText('{usuario}'));
	expect(share).toHaveValue('{usuario}');
});

it('30 guarda solo los eventos sociales y confirma', async () => {
	await social();
	fireEvent.click(await screen.findByRole('switch', { name: 'Compartidos' }));
	fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
	expect(await screen.findByText('Eventos sociales guardados')).toBeVisible();
	expect(api.saveSettings).toHaveBeenCalledWith({
		tiktok_social: { ...defaults, share: { ...defaults.share, enabled: false } },
	});
	expect(api.saveRewards).not.toHaveBeenCalled();
});

beforeEach(() =>
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe = vi.fn();
			unobserve = vi.fn();
			disconnect = vi.fn();
		},
	),
);
afterEach(() => {
	vi.unstubAllGlobals();
});

it('31 conserva el borrador tras un fallo y al volver de regalos', async () => {
	api.saveSettings.mockRejectedValueOnce(new Error('offline'));
	await social();
	fireEvent.click(await screen.findByRole('switch', { name: 'Likes' }));
	fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
	expect(await screen.findByText(/No se pudo guardar/)).toBeVisible();
	await openTab('Regalos');
	await openTab('Eventos sociales');
	expect(screen.getByRole('switch', { name: 'Likes' })).not.toBeChecked();
	fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
	expect(await screen.findByText('Eventos sociales guardados')).toBeVisible();
});

it('32 restablece los eventos sin guardar ni descartar regalos', async () => {
	api.getSettings.mockResolvedValue({
		settings: {
			tiktok_social: {
				...defaults,
				like: { enabled: false, cooldown: 300, milestone: 200, prompt: 'hola' },
			},
		},
	});
	await social();
	fireEvent.click(await screen.findByRole('button', { name: 'Restablecer valores' }));
	expect(api.saveSettings).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
	await screen.findByText('Eventos sociales guardados');
	expect(api.saveSettings).toHaveBeenCalledWith({ tiktok_social: defaults });
	expect(api.saveRewards).not.toHaveBeenCalled();
	await openTab('Regalos');
	expect(screen.getByText('Rose')).toBeVisible();
});
