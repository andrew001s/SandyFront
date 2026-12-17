import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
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
