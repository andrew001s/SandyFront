import { OnboardingProvider } from '@onboardjs/react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OnboardingShell } from './OnboardingShell';
import { steps } from './onboardingSteps';

const saveSettings = vi.hoisted(() => vi.fn());
vi.mock('@/api/settings', () => ({ saveSettings }));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ userId: 'onboarding-test', getToken: async () => 'token' }),
}));
vi.mock('next/image', () => ({ default: () => <span>Sandy Studio</span> }));
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));

beforeEach(() => {
	saveSettings.mockReset();
	localStorage.clear();
	vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

function setup(step: string, flowData = {}) {
	return render(
		<OnboardingProvider steps={steps} initialStepId={step} initialContext={{ flowData }}>
			<OnboardingShell />
		</OnboardingProvider>,
	);
}

describe('onboarding navigation and recovery', () => {
	it('preserves a hydrated draft when a different field is edited after resuming', async () => {
		render(
			<OnboardingProvider
				steps={steps}
				initialContext={{ flowData: {} }}
				customOnDataLoad={async () => ({
					currentStepId: 'ai',
					flowData: {
						aiProvider: 'gemini',
						voiceId: 'retained-voice',
						geminiApiKey: 'earlier-key',
					},
				})}
			>
				<OnboardingShell />
			</OnboardingProvider>,
		);
		const field = await screen.findByLabelText('Clave de API de Gemini');
		expect(field).toHaveValue('earlier-key');
		fireEvent.change(field, { target: { value: 'updated-key' } });
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Guardar y seguir' })).toBeEnabled(),
		);
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
		await screen.findByRole('heading', { name: 'Personalidad de la VTuber' });
		expect(saveSettings.mock.calls.at(-1)?.[0]).toMatchObject({
			ai_provider: 'gemini',
			gemini_api_key: 'updated-key',
			voice_id: 'retained-voice',
		});
	});

	it('uses the saved local AI URL when the account only returns the provider', async () => {
		localStorage.setItem('sandy_local_ai_url', 'http://localhost:11434');
		setup('ai', { aiProvider: 'local' });
		expect(await screen.findByLabelText('URL de la API')).toHaveValue('http://localhost:11434');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Guardar y seguir' })).toBeEnabled(),
		);
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
		expect(
			await screen.findByRole('heading', { name: 'Personalidad de la VTuber' }),
		).toBeInTheDocument();
		expect(saveSettings.mock.calls.at(-1)?.[0]).toMatchObject({
			ai_provider: 'local',
			local_api_url: 'http://localhost:11434',
		});
	});

	it('keeps the visible local voice defaults when resuming a provider saved on the account', async () => {
		setup('voice', { ttsProvider: 'local_tts' });
		expect(await screen.findByLabelText('URL del servidor de voz')).toHaveValue(
			'http://localhost:8020',
		);
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Guardar y seguir' })).toBeEnabled(),
		);
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
		expect(await screen.findByRole('heading', { name: 'Habla con Sandy' })).toBeInTheDocument();
	});

	it('requires AI data to continue but allows an explicit decision later', async () => {
		setup('ai');
		const field = await screen.findByLabelText('Clave de API de Gemini');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Guardar y seguir' })).toBeEnabled(),
		);
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('clave de API de Gemini');
		expect(field).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: 'Decidir después' }));
		expect(
			await screen.findByRole('heading', { name: 'Personalidad de la VTuber' }),
		).toBeInTheDocument();
	});

	it('saves the default Gemini choice and stays on the same editable step after a failed save', async () => {
		saveSettings.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ settings: {} });
		setup('ai');
		const field = await screen.findByLabelText('Clave de API de Gemini');
		fireEvent.change(field, { target: { value: 'placeholder-key' } });
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Guardar y seguir' })).toBeEnabled(),
		);
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
		expect(field).toHaveValue('placeholder-key');
		expect(saveSettings).toHaveBeenLastCalledWith(
			{ ai_provider: 'gemini', gemini_api_key: 'placeholder-key' },
			{ token: 'token' },
		);
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y seguir' }));
		expect(
			await screen.findByRole('heading', { name: 'Personalidad de la VTuber' }),
		).toBeInTheDocument();
	});

	it('shows pending tasks and keeps finalization available for retry after failure', async () => {
		saveSettings.mockRejectedValue(new Error('offline'));
		setup('completed');
		expect(await screen.findByText('Sin conexión comprobada')).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: 'Guardar y entrar al estudio' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('todavía no marcamos');
		expect(localStorage.getItem('sandy:onboarding:complete:onboarding-test')).toBeNull();
		expect(screen.getByRole('button', { name: 'Guardar y entrar al estudio' })).toBeEnabled();
		expect(saveSettings).toHaveBeenCalledWith({ onboarding_completed: true }, { token: 'token' });
	});
});

it('permite preparar solo el avatar y revisar sin exigir IA', async () => {
	setup('welcome');
	fireEvent.click(await screen.findByRole('button', { name: /Solo avatar/ }));
	expect(await screen.findByText('Paso 1 de 3')).toBeVisible();
	fireEvent.click(await screen.findByRole('button', { name: 'PNGTuber' }));
	await waitFor(() =>
		expect(screen.getByRole('button', { name: 'PNGTuber' })).toHaveAttribute(
			'aria-pressed',
			'true',
		),
	);
	fireEvent.click(screen.getByText('Guardar y seguir'));
	expect(await screen.findByText('Paso 2 de 3')).toBeVisible();
	expect(screen.queryByText('Cámara')).toBeNull();
	fireEvent.click(screen.getByText('Guardar y seguir'));
	expect(await screen.findByText('Paso 3 de 3')).toBeVisible();
	expect(screen.getByText(/PNGTuber elegido/)).toBeVisible();
	expect(screen.queryByText('Faltan datos')).toBeNull();
	fireEvent.click(screen.getByRole('button', { name: 'Revisar Avatar' }));
	fireEvent.click(await screen.findByText('Atrás'));
	fireEvent.click(await screen.findByRole('button', { name: /Avatar con IA/ }));
	expect(await screen.findByText('Paso 1 de 7')).toBeVisible();
});

it('configura los rasgos antes de elegir el proveedor en la ruta con IA', async () => {
	setup('welcome');
	fireEvent.click(await screen.findByRole('button', { name: /Avatar con IA/ }));
	fireEvent.click(await screen.findByRole('button', { name: 'LivLiv' }));
	await waitFor(() =>
		expect(screen.getByRole('button', { name: 'LivLiv' })).toHaveAttribute('aria-pressed', 'true'),
	);
	fireEvent.click(screen.getByText('Guardar y seguir'));
	fireEvent.click(await screen.findByRole('button', { name: 'Amigable' }));
	await waitFor(() => expect(screen.getByLabelText('Amabilidad')).toHaveValue('75'));
	fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Luna' } });
	await waitFor(() => expect(screen.getByLabelText('Nombre')).toHaveValue('Luna'));
	fireEvent.click(screen.getByText('Guardar y seguir'));
	expect(await screen.findByText('Paso 3 de 7')).toBeVisible();
	expect(saveSettings).toHaveBeenCalledWith(
		expect.objectContaining({
			persona_profile: expect.objectContaining({
				name: 'Luna',
				trait_levels: expect.objectContaining({ kindness: 75 }),
			}),
		}),
		expect.anything(),
	);
	expect(localStorage.getItem('sandy_avatar_software')).toBe('live2d');
});

it('solo pide cámara al probarla y libera el dispositivo al avanzar', async () => {
	const stop = vi.fn();
	const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
	const previous = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
	Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
	try {
		setup('controls', { path: 'avatar', avatarMode: 'vrm' });
		fireEvent.click(await screen.findByText('Cámara'));
		const test = await screen.findByText('Probar cámara');
		expect(getUserMedia).not.toHaveBeenCalled();
		fireEvent.click(test);
		await screen.findByText('Finalizar prueba');
		expect(getUserMedia).toHaveBeenCalledWith({ audio: false, video: true });
		fireEvent.click(screen.getByText('Guardar y seguir'));
		await screen.findByText('Paso 3 de 3');
		expect(stop).toHaveBeenCalledTimes(1);
	} finally {
		if (previous) Object.defineProperty(navigator, 'mediaDevices', previous);
		else Reflect.deleteProperty(navigator, 'mediaDevices');
	}
});

it('espera la salida, invierte la dirección al volver y respeta el movimiento reducido', async () => {
	const old = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
	const pending: Array<() => void> = [];
	const finish = () => {
		for (const resolve of pending.splice(0)) resolve();
	};
	const animate = vi.fn((_frames: Keyframe[], options: KeyframeAnimationOptions) => ({
		cancel: vi.fn(),
		finished:
			options.fill === 'forwards'
				? new Promise<void>((resolve) => {
						pending.push(resolve);
					})
				: Promise.resolve(),
	}));
	Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
	let reduced = false;
	vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
	try {
		setup('welcome');
		const start = await screen.findByRole('button', { name: /Solo avatar/ });
		expect(animate).toHaveBeenCalled();
		fireEvent.click(start);
		await waitFor(() => expect(animate.mock.calls.at(-1)?.[1].fill).toBe('forwards'));
		expect(screen.queryByText('Paso 1 de 3')).toBeNull();
		finish();
		await screen.findByText('Paso 1 de 3');
		expect(animate.mock.calls.some(([frames]) => frames[0].transform === 'translateY(105%)')).toBe(
			true,
		);
		animate.mockClear();
		fireEvent.click(screen.getByText('Atrás'));
		await waitFor(() => expect(animate.mock.calls.at(-1)?.[1].fill).toBe('forwards'));
		finish();
		const again = await screen.findByRole('button', { name: /Solo avatar/ });
		expect(
			animate.mock.calls.some(
				([frames, options]) =>
					options.fill === 'backwards' && frames[0].transform === 'translateY(-105%)',
			),
		).toBe(true);
		reduced = true;
		animate.mockClear();
		fireEvent.click(again);
		await screen.findByText('Paso 1 de 3');
		expect(animate).not.toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
		if (old) Object.defineProperty(HTMLElement.prototype, 'animate', old);
		else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
	}
});
