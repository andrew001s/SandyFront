import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CardConnectionTikTok } from './CardConnectionTikTok';
const api = vi.hoisted(() => ({ refresh: vi.fn(), post: vi.fn(), get: vi.fn() }));
vi.mock('@/api/backendClient', () => ({ backendClient: api }));
import { ServiceStartCard } from '@/components/ServiceControl/ServiceStartCard';

import type { TikTokSupervision } from '@/api/sandycore';
import { TikTokStatus } from '@/components/ServiceControl/TikTokStatus';
function Status() {
	return (
		<TikTokStatus
			state={
				(runtime as typeof runtime & { tiktok_supervision: TikTokSupervision }).tiktok_supervision
			}
			refresh={api.refresh}
		/>
	);
}
const runtime = vi.hoisted(() => ({ platforms: {} as Record<string, unknown> }));
vi.mock('@/hooks/useServiceStatus', () => ({
	useServiceStatus: () => ({
		serviceStatus: runtime,
		hasLoaded: true,
		isRunning: false,
		refresh: api.refresh,
	}),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/context/AppSettingsContext', () => ({ useAppSettings: () => ({ settings: {} }) }));
vi.mock('@/context/StatusContext', () => ({ useStatus: () => ({ setStatus: vi.fn() }) }));
vi.mock('@/lib/localBrowserAi', () => ({ prepareLocalBrowserAi: vi.fn() }));
vi.mock('thinking-orbs', () => ({ ThinkingOrb: () => null }));

function phase(phase: string) {
	Object.assign(runtime, {
		platforms: { tiktok: { connected: true, status: 'offline' } },
		tiktok_supervision: { phase, attempt: 2, retry_after: 10 },
	});
}

it('31 espera', async () => {
	phase('waiting');
	render(<Status />);
	expect(screen.getByText('TikTok LIVE · Esperando directo')).toBeVisible();
});

it('32 emision', async () => {
	phase('live');
	render(<Status />);
	expect(screen.getByText('TikTok LIVE · En directo')).toBeVisible();
});

it('33 intento y cuenta regresiva', async () => {
	vi.useFakeTimers();
	try {
		phase('retrying');
		render(<Status />);
		expect(screen.getByText('Intento 2 en 10 s')).toBeVisible();
		act(() => {
			vi.advanceTimersByTime(1000);
		});
		expect(screen.getByText('Intento 2 en 9 s')).toBeVisible();
	} finally {
		vi.useRealTimers();
	}
});

it('34 reintento manual', async () => {
	api.post.mockResolvedValueOnce({ data: { accepted: true } });
	phase('retrying');
	render(<Status />);
	const button = screen.getByRole('button', { name: 'Reintentar ahora' });
	fireEvent.click(button);
	expect(api.post).toHaveBeenCalledWith('/tiktok/retry');
	await waitFor(() => expect(button).toBeEnabled());
	expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('35 fin y error', async () => {
	phase('ended');
	const { rerender } = render(<Status />);
	expect(screen.getByText('TikTok LIVE · Directo finalizado')).toBeVisible();
	phase('failed');
	rerender(<Status />);
	expect(
		screen.getByText(
			/Puede que el canal no exista, nunca haya transmitido o no tenga acceso a LIVE/,
		),
	).toBeVisible();
});

it('36 estado solo en Conexiones', async () => {
	api.get.mockResolvedValue({ data: { username: 'demo' } });
	phase('waiting');
	const panels = (
		<>
			<CardConnectionTikTok />
			<ServiceStartCard />
		</>
	);
	const { rerender } = render(panels);
	await screen.findByText('@demo');
	expect(screen.getAllByText('TikTok LIVE · Esperando directo')).toHaveLength(1);
	phase('live');
	rerender(
		<>
			<CardConnectionTikTok />
			<ServiceStartCard />
		</>,
	);
	expect(screen.getAllByText('TikTok LIVE · En directo')).toHaveLength(1);
});

it('avisa si el servidor rechaza el reintento y actualiza el estado', async () => {
	api.refresh.mockClear();
	api.post.mockResolvedValueOnce({ data: { accepted: false } });
	phase('retrying');
	render(<Status />);
	fireEvent.click(screen.getByRole('button', { name: 'Reintentar ahora' }));
	expect(await screen.findByRole('alert')).toHaveTextContent('No hay un reintento pendiente');
	expect(api.refresh).toHaveBeenCalledOnce();
});

it('detecta el primer corte antes de cinco segundos y deja de consultar al desmontar', async () => {
	vi.useFakeTimers();
	try {
		api.refresh.mockClear();
		api.get.mockClear();
		api.get
			.mockResolvedValueOnce({ data: { phase: 'live' } })
			.mockResolvedValueOnce({ data: { phase: 'retrying' } });
		phase('live');
		const view = render(<Status />);
		await act(async () => {
			await vi.advanceTimersByTimeAsync(2000);
		});
		expect(api.get).toHaveBeenCalledWith('/tiktok/supervision');
		expect(api.refresh).not.toHaveBeenCalled();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(2000);
		});
		expect(api.refresh).toHaveBeenCalledOnce();
		view.unmount();
		await vi.advanceTimersByTimeAsync(6000);
		expect(api.get).toHaveBeenCalledTimes(2);
	} finally {
		vi.useRealTimers();
	}
});
