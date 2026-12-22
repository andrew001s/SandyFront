import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
it('confirma antes de borrar la memoria permanente', async () => {
	render(<Panel />);
	fireEvent.click(await screen.findByText('Borrar memoria permanente'));
	expect(screen.getByText('12 de 50 recuerdos')).toBeInTheDocument();
	fireEvent.click(screen.getByText('Sí, borrar recuerdos'));
	expect(await screen.findByText('0 de 50 recuerdos')).toBeInTheDocument();
});
vi.mock('@/api/backendClient', () => ({
	backendClient: {
		get: vi.fn(async () => ({
			data: {
				count: 12,
				plan: 'free',
				plans: {
					free: { total: 50, viewer: 3, recall: 3 },
					plus: { total: 500, viewer: 15, recall: 5 },
				},
			},
		})),
		delete: vi.fn(async () => ({ data: { deleted: 12 } })),
	},
}));
it('muestra uso y comparación de planes', async () => {
	render(<Panel />);
	expect(await screen.findByText('12 de 50 recuerdos')).toBeInTheDocument();
	expect(screen.getByText('Sandy Free')).toBeInTheDocument();
	expect(screen.getByText('Sandy Plus')).toBeInTheDocument();
	expect(screen.getByText('500')).toBeInTheDocument();
	expect(screen.getByText('15')).toBeInTheDocument();
});
it('permite elegir las cuatro categorías', () => {
	render(<Panel />);
	fireEvent.click(screen.getByRole('switch', { name: 'Memoria permanente' }));
	for (const name of ['Creador', 'Espectadores', 'Eventos del canal', 'Temas pendientes']) {
		const toggle = screen.getByRole('switch', { name });
		expect(toggle).toBeChecked();
		fireEvent.click(toggle);
		expect(toggle).not.toBeChecked();
	}
});
it('recupera la selección de categorías', () => {
	const long_memory = { enabled: true, viewer: false };
	expect(normalizeSettings({ long_memory }).long_memory).toEqual(long_memory);
});
it('abre la memoria permanente solo al activarla', () => {
	render(<Panel />);
	const toggle = screen.getByRole('switch', { name: 'Memoria permanente' });
	expect(toggle).not.toBeChecked();
	fireEvent.click(toggle);
	expect(toggle).toBeChecked();
});
import { AiProviderSection } from './sections/AiProviderSection';
import { initialSettingsFormState } from './settings.constants';
import { normalizeSettings } from './settings.constants';
it('recupera los ajustes inteligentes guardados', () => {
	const values = {
		chat_trigger_mode: 'smart' as const,
		smart_chat: { frequency: 0, mentions: false },
	};
	expect(normalizeSettings(values)).toMatchObject(values);
});
it('alterna Priorizar menciones directas', () => {
	openSmart();
	const toggle = screen.getByRole('switch', { name: 'Priorizar menciones directas' });
	expect(toggle).toBeChecked();
	fireEvent.click(toggle);
	expect(toggle).not.toBeChecked();
});
it('alterna Evitar repeticiones', () => {
	openSmart();
	const toggle = screen.getByRole('switch', { name: 'Evitar repeticiones' });
	expect(toggle).toBeChecked();
	fireEvent.click(toggle);
	expect(toggle).not.toBeChecked();
});
it('ajusta Tiempo mínimo entre respuestas', () => {
	openSmart();
	const input = screen.getByLabelText('Tiempo mínimo entre respuestas');
	expect(input).toHaveValue('5');
	fireEvent.change(input, { target: { value: '10' } });
	expect(input).toHaveValue('10');
});
it('ajusta Frecuencia de participación', () => {
	openSmart();
	const input = screen.getByLabelText('Frecuencia de participación');
	expect(input).toHaveValue('50');
	fireEvent.change(input, { target: { value: '80' } });
	expect(input).toHaveValue('80');
});
vi.mock('./ConversationMemoryControls', () => ({ ConversationMemoryControls: () => null }));
function Panel() {
	const [form, set] = useState(initialSettingsFormState);
	return (
		<AiProviderSection
			form={form}
			geminiState=''
			openRouterState=''
			localAiState=''
			localAiMode='api'
			browserSupportsWebGpu={false}
			setOpenRouterModalOpen={vi.fn()}
			updateField={(key, value) => set({ ...form, [key]: value })}
			updateLocalAiMode={vi.fn()}
			onProviderChange={vi.fn()}
			updateChunkSize={vi.fn()}
			updateChatTriggerMode={(mode) => set({ ...form, chat_trigger_mode: mode })}
			updateChatCommand={vi.fn()}
			updateConversationMemoryEnabled={vi.fn()}
		/>
	);
}
function openSmart() {
	render(<Panel />);
	fireEvent.mouseDown(screen.getByText('Inteligente'), { button: 0 });
}
it('mantiene ambos modos y permite activar el inteligente', () => {
	openSmart();
	for (const name of ['Por mensajes', 'Por comando', 'Inteligente'])
		expect(screen.getByText(name)).toBeInTheDocument();
	expect(screen.getByRole('tab', { name: 'Inteligente' })).toHaveAttribute('aria-selected', 'true');
});
it('36 activa las conversaciones autónomas sin cambiar el modo de chat', async () => {
	render(<Panel />);
	const toggle = screen.getByRole('switch', { name: 'Conversaciones autónomas' });
	expect(toggle).not.toBeChecked();
	fireEvent.click(toggle);
	expect(toggle).toBeChecked();
	await screen.findByText('12 de 50 recuerdos');
});
it('39 conserva configuraciones antiguas y restaura la autonomía guardada', () => {
	expect(normalizeSettings({ smart_chat: { frequency: 35 } }).smart_chat?.autonomy ?? false).toBe(
		false,
	);
	expect(normalizeSettings({ smart_chat: { autonomy: true } }).smart_chat?.autonomy).toBe(true);
});
