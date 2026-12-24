import { OnboardingProvider } from '@onboardjs/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { OnboardingShell } from './OnboardingShell';
import { onboardingReadiness } from './onboardingReadiness';
import { steps } from './onboardingSteps';
import { submitOnboardingSettings } from './onboardingSubmit';
import { PreviewRestartContext } from './useOnboardingDraft';
const accounts = vi.hoisted(() => ({ Twitch: false, Kick: false, Youtube: false }));
const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn(), save: vi.fn() }));
vi.mock('@/api/backendClient', () => ({ backendClient: api }));
vi.mock('@/api/settings', () => ({ saveSettings: api.save }));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ userId: 'test', getToken: async () => 'token' }),
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
vi.mock('@/hooks/useServiceStatus', () => ({
	useServiceStatus: () => ({ serviceStatus: null, refresh: vi.fn() }),
}));
vi.mock('@/context/TwitchAuthContext', () => ({
	TwitchAuthProvider: ({ children }: { children: React.ReactNode }) => children,
	useTwitchAuthContext: () => ({ status: accounts.Twitch, isLoading: false }),
}));
vi.mock('@/context/KickAuthContext', () => ({
	KickAuthProvider: ({ children }: { children: React.ReactNode }) => children,
	useKickAuthContext: () => ({ status: accounts.Kick, isLoading: false }),
}));
vi.mock('@/context/YoutubeAuthContext', () => ({
	YoutubeAuthProvider: ({ children }: { children: React.ReactNode }) => children,
	useYoutubeAuthContext: () => ({ status: accounts.Youtube, isLoading: false }),
}));
beforeEach(() => {
	vi.resetAllMocks();
	Object.assign(accounts, { Twitch: false, Kick: false, Youtube: false });
	vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
	let username: string | null = null;
	api.get.mockImplementation(async () => ({ data: { username } }));
	api.put.mockImplementation(async (_url, { username: value }) => {
		username = value.replace(/^@/, '');
		return { data: { username } };
	});
	api.delete.mockImplementation(async () => {
		username = null;
	});
});
function mount(preview = false) {
	return render(
		<PreviewRestartContext.Provider value={preview ? () => undefined : null}>
			<OnboardingProvider
				steps={steps}
				initialStepId='connections'
				initialContext={{
					flowData: {
						path: 'ai',
						twitchConnected: false,
						kickConnected: false,
						youtubeConnected: false,
					},
				}}
			>
				<OnboardingShell />
			</OnboardingProvider>
		</PreviewRestartContext.Provider>,
	);
}
async function navigate(label: string) {
	const button = screen.getByRole('button', { name: label });
	await waitFor(() => expect(button).toBeEnabled());
	fireEvent.click(button);
}
async function open() {
	mount();
	fireEvent.click(await screen.findByRole('button', { name: 'Vincular canal' }));
	return screen.findByLabelText('Usuario de TikTok');
}
async function link(value = '@demo') {
	const input = await open();
	fireEvent.change(input, { target: { value } });
	fireEvent.click(screen.getByRole('button', { name: 'Vincular' }));
}

it('01 cuarta plataforma', async () => {
	mount();
	await screen.findByText('TikTok LIVE');
	expect(
		screen
			.getAllByRole('heading')
			.map((h) => h.textContent)
			.filter((h) => ['Twitch', 'Kick', 'YouTube', 'TikTok LIVE'].includes(h || '')),
	).toEqual(['Twitch', 'Kick', 'YouTube', 'TikTok LIVE']);
});

it('02 beta', async () => {
	mount();
	expect(await screen.findByText('Beta')).toBeVisible();
});

it('03 icono', async () => {
	mount();
	expect(await screen.findByRole('img', { name: 'TikTok' })).toBeVisible();
});

it('04 despliega el formulario', async () => {
	expect(await open()).toBeVisible();
});

it('05 acepta con o sin arroba', async () => {
	await link('@demo');
	fireEvent.click(await screen.findByText('Cambiar'));
	fireEvent.change(screen.getByLabelText('Usuario de TikTok'), { target: { value: 'otro' } });
	fireEvent.click(screen.getByText('Vincular'));
	expect(await screen.findByText('@otro')).toBeVisible();
});

it('06 rechaza nombres inválidos sin enviar', async () => {
	await link('mala ruta');
	expect(api.put).not.toHaveBeenCalled();
	expect(await screen.findByRole('alert')).toHaveTextContent('inválido');
});

it('07 bloquea entrada vacía', async () => {
	const field = await open();
	fireEvent.change(field, { target: { value: '  ' } });
	expect(screen.getByText('Vincular')).toBeDisabled();
});

it('08 vincula sin contraseña', async () => {
	await link();
	await screen.findByText('@demo');
	expect(api.put).toHaveBeenCalledWith('/tiktok', { username: '@demo' });
	expect(document.querySelector('input[type=password]')).toBeNull();
});

it('09 canal sin emisión', async () => {
	await link();
	await screen.findByText('@demo');
	expect(screen.getByText(/cuando inicies los servicios/i)).toBeVisible();
});

it('10 impide doble envío', async () => {
	api.put.mockReturnValueOnce(new Promise(() => undefined));
	await link();
	fireEvent.click(screen.getByText('Vinculando…'));
	expect(api.put).toHaveBeenCalledOnce();
});

it('11 conserva el nombre y reintenta', async () => {
	api.put.mockRejectedValueOnce(new Error());
	await link();
	await screen.findByRole('alert');
	fireEvent.click(screen.getByText('Vincular'));
	expect(await screen.findByText('@demo')).toBeVisible();
});

it('12 cambia y desvincula', async () => {
	await link();
	fireEvent.click(await screen.findByText('Cambiar'));
	fireEvent.change(screen.getByLabelText('Usuario de TikTok'), { target: { value: 'luz' } });
	fireEvent.click(screen.getByText('Vincular'));
	await screen.findByText('@luz');
	fireEvent.click(screen.getByText('Desvincular'));
	await waitFor(() => expect(screen.queryByText('@luz')).toBeNull());
	expect(api.delete).toHaveBeenCalledWith('/tiktok');
});

it('13 recupera vínculo anterior', async () => {
	api.get.mockResolvedValueOnce({ data: { username: 'luna' } });
	mount();
	expect(await screen.findByText('@luna')).toBeVisible();
});

it('14 completa con TikTok únicamente', async () => {
	await link();
	await screen.findByText('@demo');
	await navigate('Guardar y seguir');
	await screen.findByRole('heading', { name: 'Revisa tu configuración' });
	expect(api.put).toHaveBeenCalledOnce();
});

it('15 permite omitir', async () => {
	mount();
	await screen.findByText('Vincular canal');
	await navigate('Decidir después');
	await screen.findByRole('heading', { name: 'Revisa tu configuración' });
	expect(api.put).not.toHaveBeenCalled();
});

it('16 incluye el canal en el resumen', async () => {
	expect(
		onboardingReadiness({ path: 'ai', tiktokLinked: true }).find((r) => r.step === 'connections')
			?.status,
	).toContain('TikTok LIVE');
});

it('17 vinculado no implica estar en directo', async () => {
	await link();
	await screen.findByText('@demo');
	await navigate('Guardar y seguir');
	await screen.findByRole('heading', { name: 'Revisa tu configuración' });
	expect(screen.getByText('TikTok LIVE · Canal vinculado')).toBeVisible();
	expect(screen.queryByText(/En directo/i)).toBeNull();
});

it('18 recupera al revisar el paso', async () => {
	await link();
	await screen.findByText('@demo');
	await navigate('Guardar y seguir');
	await screen.findByRole('heading', { name: 'Revisa tu configuración' });
	fireEvent.click(screen.getByRole('button', { name: 'Revisar Chat del directo' }));
	expect(await screen.findByText('@demo')).toBeVisible();
	expect(api.put).toHaveBeenCalledOnce();
});

it('19 finalizar no sobrescribe la vinculación', async () => {
	await link();
	await screen.findByText('@demo');
	await submitOnboardingSettings({ path: 'ai', tiktokLinked: true }, 'token', true);
	expect(api.save).toHaveBeenCalledWith({ onboarding_completed: true }, { token: 'token' });
	expect(api.delete).not.toHaveBeenCalled();
	expect(api.put).toHaveBeenCalledOnce();
});

it('21 conserva las otras conexiones', async () => {
	Object.assign(accounts, { Twitch: true, Kick: true, Youtube: true });
	await link();
	await screen.findByText('@demo');
	for (const name of ['Twitch', 'Kick', 'YouTube'])
		expect(screen.getByText(`Desconectar ${name}`)).toBeEnabled();
	await navigate('Guardar y seguir');
	await screen.findByText('TikTok LIVE · Canal vinculado');
	for (const name of ['Twitch', 'Kick', 'YouTube'])
		expect(screen.getByText(`${name} · Conectado`)).toBeVisible();
	expect(api.delete).not.toHaveBeenCalled();
});

it('22 TikTok en simulación', async () => {
	mount(true);
	expect(await screen.findByText('TikTok LIVE · Beta')).toBeVisible();
});

it('23 simula vinculación', async () => {
	mount(true);
	fireEvent.click(await screen.findByText('Conectar TikTok LIVE · Beta'));
	await screen.findByText('Desconectar TikTok LIVE · Beta');
	await navigate('Continuar');
	expect(await screen.findByText('TikTok LIVE · Canal vinculado')).toBeVisible();
});

it('24 simula desvinculación', async () => {
	mount(true);
	fireEvent.click(await screen.findByText('Conectar TikTok LIVE · Beta'));
	await screen.findByText('Desconectar TikTok LIVE · Beta');
	fireEvent.click(screen.getByText('Desconectar TikTok LIVE · Beta'));
	expect(await screen.findByText('Conectar TikTok LIVE · Beta')).toBeEnabled();
});

it('25 la simulación nunca consulta o cambia el canal real', async () => {
	mount(true);
	fireEvent.click(await screen.findByText('Conectar TikTok LIVE · Beta'));
	await screen.findByText('Desconectar TikTok LIVE · Beta');
	fireEvent.click(screen.getByText('Desconectar TikTok LIVE · Beta'));
	await screen.findByText('Conectar TikTok LIVE · Beta');
	for (const op of [api.put, api.get, api.delete, api.save]) expect(op).not.toHaveBeenCalled();
});

it('bloquea navegación al vincular y desvincular hasta confirmar', async () => {
	let finish!: () => void;
	api.put.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = () => resolve({ data: { username: 'demo' } });
			}),
	);
	await link();
	for (const label of ['Guardar y seguir', 'Guardar y salir', 'Decidir después', 'Atrás'])
		expect(screen.getByText(label)).toBeDisabled();
	finish();
	await screen.findByText('@demo');
	await waitFor(() => expect(screen.getByText('Guardar y seguir')).toBeEnabled());
	api.delete.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finish = () => resolve({});
			}),
	);
	fireEvent.click(screen.getByText('Desvincular'));
	expect(screen.getByText('Guardar y seguir')).toBeDisabled();
	finish();
	await screen.findByText('Vincular canal');
	await waitFor(() => expect(screen.getByText('Guardar y seguir')).toBeEnabled());
	await navigate('Guardar y seguir');
	expect(await screen.findByText('TikTok LIVE · Sin vincular')).toBeVisible();
});

it('no permite sobrescribir el canal si falla la consulta y permite recuperarlo', async () => {
	api.get
		.mockRejectedValueOnce(new Error())
		.mockResolvedValueOnce({ data: { username: 'anterior' } });
	mount();
	await screen.findByRole('alert');
	expect(screen.queryByText('Vincular canal')).toBeNull();
	fireEvent.click(screen.getByText('Reintentar consulta'));
	expect(await screen.findByText('@anterior')).toBeVisible();
	expect(api.put).not.toHaveBeenCalled();
	expect(api.delete).not.toHaveBeenCalled();
});

it('avisa del nombre pendiente sin vincular y permite omitir explícitamente', async () => {
	const field = await open();
	fireEvent.change(field, { target: { value: '@demo' } });
	await navigate('Guardar y seguir');
	expect(await screen.findByRole('alert')).toHaveTextContent('Vincular');
	expect(field).toHaveValue('@demo');
	await navigate('Decidir después');
	await screen.findByRole('heading', { name: 'Revisa tu configuración' });
	expect(api.put).not.toHaveBeenCalled();
});

it('cancelar un cambio conserva el canal original y permite avanzar', async () => {
	await link();
	fireEvent.click(await screen.findByText('Cambiar'));
	fireEvent.change(screen.getByLabelText('Usuario de TikTok'), { target: { value: 'otro' } });
	await navigate('Guardar y salir');
	expect(await screen.findByRole('alert')).toHaveTextContent('Vincular');
	fireEvent.click(screen.getByText('Cancelar'));
	expect(screen.queryByRole('alert')).toBeNull();
	await navigate('Guardar y seguir');
	expect(await screen.findByText('TikTok LIVE · Canal vinculado')).toBeVisible();
	expect(api.put).toHaveBeenCalledOnce();
});

it('detalla plataformas conectadas y desconectadas sin ocultar TikTok', async () => {
	accounts.Kick = true;
	await link();
	await screen.findByText('@demo');
	await navigate('Guardar y seguir');
	await screen.findByText('TikTok LIVE · Canal vinculado');
	expect(screen.getByText('Kick · Conectado')).toBeVisible();
	expect(screen.getByText('Twitch · Sin conectar')).toBeVisible();
	expect(screen.getByText('YouTube · Sin conectar')).toBeVisible();
});

it('una respuesta incompleta no equivale a un canal sin vincular', async () => {
	api.get.mockResolvedValueOnce({ data: {} });
	mount();
	await screen.findByRole('alert');
	expect(screen.queryByText('Vincular canal')).toBeNull();
	await navigate('Decidir después');
	expect(await screen.findByText('TikTok LIVE · Sin comprobar')).toBeVisible();
	expect(api.put).not.toHaveBeenCalled();
	expect(api.delete).not.toHaveBeenCalled();
});
