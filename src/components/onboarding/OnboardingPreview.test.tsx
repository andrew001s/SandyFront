import { getSettings, saveSettings } from '@/api/settings';
import OnboardingPage from '@/app/onboarding/page';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/api/settings', () => ({ getSettings: vi.fn(), saveSettings: vi.fn() }));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ userId: 'preview-test', isLoaded: true, isSignedIn: true }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	localStorage.clear();
});

const page = () => OnboardingPage({ searchParams: Promise.resolve({ preview: 'true' }) });
it('ignora la vista previa en producción', async () => {
	vi.stubEnv('NODE_ENV', 'production');
	expect((await page()).props.preview).toBeFalsy();
});
it('permite repetir ambas rutas sin guardar datos de la cuenta ni del dispositivo', async () => {
	vi.stubEnv('NODE_ENV', 'development');
	vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
	localStorage.setItem('sandy:onboarding:complete:preview-test', '1');
	localStorage.setItem('sandy_avatar_software', 'vrm');
	const before = JSON.stringify(localStorage);
	render(await page());
	fireEvent.click(await screen.findByRole('button', { name: /Solo avatar/ }));
	fireEvent.click(await screen.findByRole('button', { name: 'PNGTuber' }));
	await waitFor(() =>
		expect(screen.getByRole('button', { name: 'PNGTuber' })).toHaveAttribute(
			'aria-pressed',
			'true',
		),
	);
	fireEvent.click(screen.getByText('Continuar'));
	await screen.findByText('Paso 2 de 3');
	fireEvent.click(screen.getByText('Continuar'));
	fireEvent.click(await screen.findByText('Volver a empezar'));
	fireEvent.click(await screen.findByRole('button', { name: /Avatar con IA/ }));
	for (let i = 1; i < 6; i++) {
		await screen.findByText(`Paso ${i} de 7`);
		fireEvent.click(screen.getByText('Decidir después'));
	}
	fireEvent.click(await screen.findByText('Conectar Twitch'));
	await screen.findByText('Desconectar Twitch');
	fireEvent.click(screen.getByText('Continuar'));
	await screen.findByText('Paso 7 de 7');
	expect(getSettings).not.toHaveBeenCalled();
	expect(saveSettings).not.toHaveBeenCalled();
	expect(JSON.stringify(localStorage)).toBe(before);
});
