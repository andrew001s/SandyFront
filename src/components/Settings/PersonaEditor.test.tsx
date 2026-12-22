import { getSettings, saveSettings } from '@/api/settings';
import { normalizeSandyCoreConfig } from '@/lib/sandycore-config';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
it('guarda memoria permanente independientemente del historial', async () => {
	account.settings = {
		long_memory: { enabled: true, viewer: false },
		conversation_memory_enabled: false,
	};
	render(<AccountPanel />);
	fireEvent.click(screen.getByText('Guardar ajustes'));
	await waitFor(() =>
		expect(saveSettings).toHaveBeenCalledWith(
			expect.objectContaining({
				long_memory: { enabled: true, viewer: false },
				conversation_memory_enabled: false,
			}),
			{ token: 'token' },
		),
	);
	account.settings = {};
});
import { SandyCoreConfigPanel } from './SandyCoreConfigPanel';
it('envía las preferencias inteligentes de la cuenta', async () => {
	account.settings = {
		chat_trigger_mode: 'smart',
		smart_chat: { cooldown: 0, deduplicate: false },
	};
	render(<AccountPanel />);
	fireEvent.click(screen.getByText('Guardar ajustes'));
	await waitFor(() =>
		expect(saveSettings).toHaveBeenCalledWith(
			expect.objectContaining({
				chat_trigger_mode: 'smart',
				smart_chat: { cooldown: 0, deduplicate: false },
			}),
			{ token: 'token' },
		),
	);
	account.settings = {};
});
it('lee una regla antigua en texto plano', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	fireEvent.change(screen.getByLabelText('Importar personalidad JSON'), {
		target: {
			files: [new File([JSON.stringify({ name: 'Mar', rules: 'Sé breve' })], 'perfil.json')],
		},
	});
	await screen.findByDisplayValue('Mar');
	expect(screen.getByLabelText('Instrucción 1')).toHaveValue('Sé breve');
});
it('guarda ejemplos y reglas por personaje', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	const persona_profile = {
		name: 'Mar',
		rules: [{ text: 'Pausa', enabled: false }],
		conversation_examples: [{ user: 'Hola', assistant: 'Qué tal' }],
	};
	fireEvent.change(screen.getByLabelText('Importar personalidad JSON'), {
		target: { files: [new File([JSON.stringify(persona_profile)], 'perfil.json')] },
	});
	await screen.findByDisplayValue('Mar');
	edit('Nombre del perfil de personaje', 'Mar');
	fireEvent.click(screen.getByLabelText('Guardar perfil actual en la cuenta'));
	await waitFor(() =>
		expect(saveSettings).toHaveBeenCalledWith(
			{ character_profiles: [expect.objectContaining({ persona_profile })] },
			{ token: 'token' },
		),
	);
});
it('requiere ambas partes', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	const add = screen.getByText('Añadir ejemplo');
	expect(add).toBeDisabled();
	edit('Mensaje del usuario', 'Hola');
	edit('Respuesta del personaje', '  ');
	expect(add).toBeDisabled();
});
it('gestiona ejemplos de conversación', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Mensaje del usuario', 'Hola');
	edit('Respuesta del personaje', 'Buenas');
	fireEvent.click(screen.getByText('Añadir ejemplo'));
	fireEvent.click(screen.getByLabelText('Editar ejemplo 1'));
	edit('Respuesta del personaje', 'Buena noche');
	fireEvent.click(screen.getByText('Guardar ejemplo'));
	expect(screen.getByText('Buena noche')).toBeInTheDocument();
	fireEvent.click(screen.getByLabelText('Eliminar ejemplo 1'));
	expect(screen.queryByText('Buena noche')).toBeNull();
});
it('activa y desactiva instrucciones por separado', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	for (const rule of ['Sé breve', 'Usa humor']) {
		edit('Nueva instrucción', rule);
		fireEvent.click(screen.getByText('Añadir instrucción'));
	}
	const toggle = screen.getByRole('switch', { name: 'Usar instrucción 1' });
	fireEvent.click(toggle);
	expect(toggle).not.toBeChecked();
	expect(screen.getByLabelText('Usar instrucción 2')).toBeChecked();
	fireEvent.click(toggle);
	expect(toggle).toBeChecked();
});
it('gestiona instrucciones', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Nueva instrucción', 'Sé breve');
	fireEvent.click(screen.getByText('Añadir instrucción'));
	edit('Instrucción 1', 'Sé amable');
	expect(screen.getByDisplayValue('Sé amable')).toBeInTheDocument();
	fireEvent.click(screen.getByLabelText('Eliminar instrucción 1'));
	expect(screen.queryByLabelText('Instrucción 1')).toBeNull();
});
it('cambia de personaje sin heredar intensidades y recupera el perfil guardado', async () => {
	vi.mocked(getSettings).mockResolvedValueOnce({
		settings: {
			character_profiles: [
				{
					id: '1',
					name: 'Sol',
					tts_provider: 'edge_tts',
					persona_profile: { name: 'Sol', trait_levels: { energy: 95 } },
				},
				{
					id: '2',
					name: 'Luna',
					tts_provider: 'edge_tts',
					persona_profile: { name: 'Luna', trait_levels: { humor: 10 } },
				},
			],
		},
	});
	render(<Panel />);
	const sol = await screen.findByLabelText('Aplicar perfil Sol');
	fireEvent.click(sol);
	expect(screen.getByLabelText('Energía')).toHaveValue('95');
	fireEvent.click(screen.getByLabelText('Aplicar perfil Luna'));
	expect(screen.getByLabelText('Energía')).toHaveValue('50');
	expect(screen.getByLabelText('Humor')).toHaveValue('10');
	fireEvent.click(sol);
	expect(screen.getByLabelText('Energía')).toHaveValue('95');
});
it('importa y guarda intensidades en el perfil de la cuenta', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	const file = new File(
		[JSON.stringify({ name: 'Luna', trait_levels: { humor: 0, energy: 100 } })],
		'perfil.json',
	);
	fireEvent.change(screen.getByLabelText('Importar personalidad JSON'), {
		target: { files: [file] },
	});
	await screen.findByDisplayValue('Luna');
	expect(screen.getByLabelText('Humor')).toHaveValue('0');
	edit('Nombre del perfil de personaje', 'Noche');
	fireEvent.click(screen.getByLabelText('Guardar perfil actual en la cuenta'));
	await waitFor(() =>
		expect(saveSettings).toHaveBeenCalledWith(
			{
				character_profiles: [
					expect.objectContaining({
						persona_profile: { name: 'Luna', trait_levels: { humor: 0, energy: 100 } },
					}),
				],
			},
			{ token: 'token' },
		),
	);
});
it('mantiene el estilo original en perfiles sin intensidades', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Nombre', 'Luna');
	expect(screen.getAllByText('Según el perfil')).toHaveLength(6);
	edit('Humor', '80');
	expect(screen.getAllByText('Según el perfil')).toHaveLength(5);
	fireEvent.click(screen.getByText('Restablecer todos'));
	expect(screen.getAllByText('Según el perfil')).toHaveLength(6);
	expect(screen.getByLabelText('Nombre')).toHaveValue('Luna');
});
it('restablece un rasgo o todos sin afectar al resto', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Humor', '85');
	edit('Energía', '10');
	fireEvent.click(screen.getByLabelText('Restablecer Humor'));
	expect(screen.getByLabelText('Humor')).toHaveValue('50');
	expect(screen.getByLabelText('Energía')).toHaveValue('10');
	fireEvent.click(screen.getByText('Restablecer todos'));
	expect(screen.getByLabelText('Energía')).toHaveValue('50');
});
it('describe la intensidad de cada rasgo al moverlo', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	for (const slider of screen.getAllByRole('slider')) {
		fireEvent.change(slider, { target: { value: '10' } });
		const low = slider.getAttribute('aria-valuetext');
		expect(low).toMatch(/^10 · /);
		fireEvent.change(slider, { target: { value: '95' } });
		expect(slider.getAttribute('aria-valuetext')).toMatch(/^95 · /);
		expect(slider.getAttribute('aria-valuetext')?.slice(5)).not.toBe(low?.slice(5));
	}
});
it('muestra seis rasgos de 0 a 100', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	for (const name of ['Sarcasmo', 'Amabilidad', 'Energía', 'Humor', 'Formalidad', 'Iniciativa']) {
		const slider = screen.getByRole('slider', { name });
		expect(slider).toHaveAttribute('min', '0');
		expect(slider).toHaveAttribute('max', '100');
	}
});

const getToken = vi.hoisted(() => vi.fn(async () => 'token'));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ getToken, isLoaded: true, isSignedIn: true }),
}));
vi.mock('@/api/settings', () => ({
	getSettings: vi.fn(async () => ({ settings: {} })),
	saveSettings: vi.fn(async () => ({ settings: {} })),
}));

function Panel() {
	const [config, setConfig] = useState(() => normalizeSandyCoreConfig({}));
	return (
		<SandyCoreConfigPanel
			config={config}
			voice={{ provider: 'edge_tts', voiceId: '', language: 'es' }}
			onApplyProfile={() => undefined}
			onConfigChange={setConfig}
		/>
	);
}
function edit(label: string, value: string) {
	fireEvent.change(screen.getByLabelText(label), { target: { value } });
}
it('crea la identidad sin importar JSON', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Nombre', 'Luna');
	edit('Edad', '24');
	edit('Nacionalidad', 'ecuatoriana');
	edit('Arquetipo', 'Exploradora');
	expect(screen.getByLabelText('Nombre')).toHaveValue('Luna');
	expect(screen.getByLabelText('Arquetipo')).toHaveValue('Exploradora');
});
it('edita historia y gustos', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Historia', 'Vive en la luna');
	edit('Comida favorita', 'Pizza');
	edit('Música favorita', 'Rock');
	expect(screen.getByLabelText('Historia')).toHaveValue('Vive en la luna');
	expect(screen.getByLabelText('Comida favorita')).toHaveValue('Pizza');
	expect(screen.getByLabelText('Música favorita')).toHaveValue('Rock');
});
it('añade, edita y elimina relaciones', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Persona', 'Alex');
	edit('Relación', 'Amigo');
	fireEvent.click(screen.getByText('Añadir relación'));
	edit('Relación con Alex', 'Hermano');
	expect(screen.getByLabelText('Relación con Alex')).toHaveValue('Hermano');
	fireEvent.click(screen.getByLabelText('Eliminar relación con Alex'));
	expect(screen.queryByText('Alex')).toBeNull();
});
it('configura el tono y las expresiones', async () => {
	render(<Panel />);
	await screen.findByText('Aún no guardaste perfiles.');
	edit('Tono', 'Sereno');
	for (const [label, value] of [
		['Muletilla', 'Bueno'],
		['Frase frecuente', 'Nos vemos'],
		['Modismo', 'De una'],
	]) {
		edit(label, value);
		fireEvent.click(screen.getByLabelText(`Añadir ${label.toLowerCase()}`));
		expect(screen.getByText(value)).toBeInTheDocument();
		fireEvent.click(screen.getByLabelText(`Quitar ${value}`));
		expect(screen.queryByText(value)).toBeNull();
	}
	expect(screen.getByLabelText('Tono')).toHaveValue('Sereno');
});
it('aplica un perfil guardado sin mezclar borradores del personaje anterior', async () => {
	vi.mocked(getSettings).mockResolvedValueOnce({
		settings: {
			character_profiles: [
				{ id: '1', name: 'Noche', persona_profile: { name: 'Luna' }, tts_provider: 'edge_tts' },
			],
		},
	} as Awaited<ReturnType<typeof getSettings>>);
	render(<Panel />);
	edit('Persona', 'Alex');
	fireEvent.click(await screen.findByLabelText('Aplicar perfil Noche'));
	expect(screen.getByLabelText('Nombre')).toHaveValue('Luna');
	expect(screen.getByLabelText('Persona')).toHaveValue('');
	edit('Nombre', 'Sol');
	expect(screen.getByLabelText('Nombre')).toHaveValue('Sol');
});
it('conserva reglas y expresiones importadas al cambiar el tono', async () => {
	const profile = {
		name: 'Luna',
		rules: ['Habla en español'],
		core_traits: ['Curiosa'],
		speech_style: { tone: 'Formal', modismos: ['De una'] },
	};
	render(<Panel />);
	const file = new File([JSON.stringify({ persona_profile: profile })], 'luna.json', {
		type: 'application/json',
	});
	fireEvent.change(screen.getByLabelText('Importar personalidad JSON'), {
		target: { files: [file] },
	});
	await screen.findByDisplayValue('Formal');
	edit('Tono', 'Cercano');
	edit('Nombre del perfil de personaje', 'Noche');
	fireEvent.click(screen.getByLabelText('Guardar perfil actual en la cuenta'));
	await waitFor(() =>
		expect(saveSettings).toHaveBeenCalledWith(
			{
				character_profiles: [
					expect.objectContaining({
						persona_profile: {
							...profile,
							speech_style: { ...profile.speech_style, tone: 'Cercano' },
						},
					}),
				],
			},
			{ token: 'token' },
		),
	);
});
import type { SettingsPayload } from '@/api/settings';
import { useSettingsPanel } from './useSettingsPanel';
const account = vi.hoisted(() => ({ settings: {} as SettingsPayload, refreshSettings: vi.fn() }));
vi.mock('@/context/AppSettingsContext', () => ({ useAppSettings: () => account }));
vi.mock('@/api/sandycore', () => ({ stop: vi.fn() }));
vi.mock('posthog-js', () => ({ default: { capture: vi.fn() } }));
function AccountPanel() {
	const panel = useSettingsPanel();
	return (
		<>
			<SandyCoreConfigPanel
				config={panel.sandyConfig}
				voice={{ provider: 'edge_tts', voiceId: '', language: 'es' }}
				onApplyProfile={() => undefined}
				onConfigChange={panel.handleSandyConfigChange}
			/>
			<button type='button' onClick={panel.handleSave}>
				Guardar ajustes
			</button>
		</>
	);
}
it('recupera los ajustes del personaje al reabrir la cuenta', async () => {
	vi.mocked(saveSettings).mockImplementationOnce(async (payload) => {
		account.settings = { ...account.settings, ...payload };
		return { settings: account.settings } as Awaited<ReturnType<typeof saveSettings>>;
	});
	const view = render(<AccountPanel />);
	edit('Nombre', 'Aurora');
	edit('Tono', 'Alegre');
	fireEvent.click(screen.getByText('Guardar ajustes'));
	await waitFor(() => expect(account.refreshSettings).toHaveBeenCalled());
	view.unmount();
	render(<AccountPanel />);
	await screen.findByText('Aún no guardaste perfiles.');
	expect(screen.getByLabelText('Nombre')).toHaveValue('Aurora');
	expect(screen.getByLabelText('Tono')).toHaveValue('Alegre');
});
