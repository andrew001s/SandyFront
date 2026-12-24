import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { CardConnectionTikTok } from './CardConnectionTikTok';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('@/api/backendClient', () => ({ backendClient: api }));

beforeEach(() => {
	vi.clearAllMocks();
	api.get.mockResolvedValue({ data: { username: null } });
});

test('muestra TikTok sin vincular', async () => {
	render(<CardConnectionTikTok />);
	expect(await screen.findByRole('textbox', { name: 'Usuario de TikTok' })).toHaveValue('');
	expect(screen.getByText('Sin vincular')).toBeVisible();
});

async function save(name: string) {
	fireEvent.change(await screen.findByRole('textbox'), { target: { value: name } });
	fireEvent.click(screen.getByRole('button', { name: 'Vincular' }));
}

test('guarda el canal introducido', async () => {
	api.put.mockResolvedValue({ data: { username: 'isra.desu' } });
	render(<CardConnectionTikTok />);
	await save('@isra.desu');
	expect(await screen.findByText('@isra.desu')).toBeVisible();
	expect(api.put).toHaveBeenCalledWith('/tiktok', { username: '@isra.desu' });
});

test('recupera el canal de la cuenta al cargar', async () => {
	api.get.mockResolvedValue({ data: { username: 'demo' } });
	render(<CardConnectionTikTok />);
	expect(await screen.findByText('@demo')).toBeVisible();
	expect(api.get).toHaveBeenCalledWith('/tiktok');
	expect(screen.getByText('Vinculado')).toBeVisible();
});

test('cambia y desvincula el canal', async () => {
	api.get.mockResolvedValue({ data: { username: 'anterior' } });
	api.put.mockResolvedValue({ data: { username: 'nuevo' } });
	api.delete.mockResolvedValue({ status: 204 });
	render(<CardConnectionTikTok />);
	fireEvent.click(await screen.findByRole('button', { name: 'Cambiar' }));
	await save('nuevo');
	expect(await screen.findByText('@nuevo')).toBeVisible();
	fireEvent.click(screen.getByRole('button', { name: 'Desvincular' }));
	expect(await screen.findByRole('textbox')).toHaveValue('');
	expect(api.delete).toHaveBeenCalledWith('/tiktok');
});

test('explica el error y conserva el usuario para corregirlo', async () => {
	api.put.mockRejectedValueOnce({ response: { status: 422 } });
	render(<CardConnectionTikTok />);
	await save('@demo.');
	expect(await screen.findByRole('alert')).toHaveTextContent('Usuario de TikTok inválido');
	expect(screen.getByRole('textbox')).toHaveValue('@demo.');
	expect(screen.getByRole('button', { name: 'Vincular' })).toBeEnabled();
});

import { ServiceStartCard } from '@/components/ServiceControl/ServiceStartCard';

const runtime = vi.hoisted(() => ({ platforms: {} as Record<string, unknown> }));
vi.mock('@/hooks/useServiceStatus', () => ({
	useServiceStatus: () => ({
		serviceStatus: runtime,
		hasLoaded: true,
		isRunning: false,
		refresh: vi.fn(),
	}),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/AppSettingsContext', () => ({ useAppSettings: () => ({ settings: {} }) }));
vi.mock('@/context/StatusContext', () => ({ useStatus: () => ({ setStatus: vi.fn() }) }));
vi.mock('@/lib/localBrowserAi', () => ({ prepareLocalBrowserAi: vi.fn() }));
vi.mock('thinking-orbs', () => ({ ThinkingOrb: () => null }));

test('permite iniciar solo con TikTok', () => {
	runtime.platforms = { tiktok: { connected: true, running: false, status: 'linked' } };
	render(<ServiceStartCard />);
	expect(screen.getByRole('button', { name: 'Iniciar servicios' })).toBeEnabled();
});

test('omite el estado de TikTok en la tarjeta de emisión', () => {
	const { rerender } = render(<ServiceStartCard />);
	for (const [status, label] of Object.entries({
		linked: 'Vinculado',
		unlinked: 'Sin vincular',
		connecting: 'Conectando…',
		connected: 'Conectado',
		offline: 'Sin directo',
		error: 'Error de conexión',
	})) {
		runtime.platforms = {
			tiktok: { connected: status !== 'unlinked', running: status === 'connected', status },
		};
		rerender(<ServiceStartCard />);
		expect(screen.queryByText(`TikTok LIVE · ${label}`)).not.toBeInTheDocument();
	}
});

test('un servidor anterior permite Twitch sin inventar un estado de TikTok', () => {
	runtime.platforms = { twitch: { connected: true, running: false } };
	render(<ServiceStartCard />);
	expect(screen.getByRole('button', { name: 'Iniciar servicios' })).toBeEnabled();
	expect(screen.queryByText(/TikTok LIVE/)).not.toBeInTheDocument();
});

test('TT10 20 inicia desde el estudio solo con TikTok', async () => {
	runtime.platforms = { tiktok: { connected: true, running: false, status: 'linked' } };
	api.get.mockResolvedValue({ data: {} });
	render(<ServiceStartCard />);
	fireEvent.click(screen.getByRole('button', { name: 'Iniciar servicios' }));
	await waitFor(() => expect(api.get).toHaveBeenCalledWith('/start', { params: { bot: false } }));
});
