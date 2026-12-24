import { CURRENT_NEWS_VERSION, SANDY_NEWS_STORAGE_KEY } from '@/components/modals/NewsModal';
import { rememberStudioEntry } from '@/lib/onboarding/keys';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { StudioIntro } from './StudioIntro';
import { DASHBOARD_TOUR_STORAGE_KEY } from './dashboardTour';

const start = vi.hoisted(() => vi.fn());
vi.mock('nextstepjs', () => ({
	useNextStep: () => ({ startNextStep: start, isNextStepVisible: false }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/image', () => ({ default: () => null }));
beforeEach(() => {
	localStorage.clear();
	sessionStorage.clear();
	start.mockClear();
});
it('espera al cierre real de novedades y al montaje del estudio', async () => {
	const view = render(
		<>
			<StudioIntro userId='a' />
			<div />
		</>,
	);
	fireEvent.click(await screen.findByText('Entendido'));
	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
	expect(start).not.toHaveBeenCalled();
	view.rerender(
		<>
			<StudioIntro userId='a' />
			<div id='studio-tour-header' />
		</>,
	);
	await waitFor(() => expect(start).toHaveBeenCalledWith('dashboard-tour'));
	expect(start).toHaveBeenCalledTimes(1);
});
it('no inicia el recorrido encima del diálogo aunque el estudio esté listo', async () => {
	render(
		<>
			<StudioIntro userId='a' />
			<div id='studio-tour-header' />
		</>,
	);
	const close = await screen.findByText('Entendido');
	expect(start).not.toHaveBeenCalled();
	fireEvent.click(close);
	await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
});
it('prioriza el recorrido sin IA al entrar desde la bienvenida', () => {
	rememberStudioEntry('a', 'avatar');
	render(
		<>
			<StudioIntro userId='a' />
			<div id='studio-tour-header' />
		</>,
	);
	expect(screen.queryByRole('dialog')).toBeNull();
	expect(start).toHaveBeenCalledWith('avatar-tour');
});
it('respeta el recorrido ya completado', () => {
	localStorage.setItem(SANDY_NEWS_STORAGE_KEY, CURRENT_NEWS_VERSION);
	localStorage.setItem(`${DASHBOARD_TOUR_STORAGE_KEY}:a`, '1');
	render(
		<>
			<StudioIntro userId='a' />
			<div id='studio-tour-header' />
		</>,
	);
	expect(start).not.toHaveBeenCalled();
});
