import { saveSettings } from '@/api/settings';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LiveAutonomy } from './LiveAutonomy';
vi.mock('@/api/settings', () => ({ saveSettings: vi.fn(async () => ({ settings: {} })) }));
vi.mock('@/context/AppSettingsContext', () => ({
	useAppSettings: () => ({
		refreshSettings: vi.fn(),
		settings: { smart_chat: { cooldown: 18, autonomy: false } },
	}),
}));
it('guarda solo el bloque de chat sin alterar sus demás preferencias durante el directo', async () => {
	render(<LiveAutonomy connected={['twitch']} />);
	fireEvent.click(screen.getByRole('switch', { name: 'Conversaciones autónomas' }));
	fireEvent.click(screen.getByText('Aplicar en directo'));
	await waitFor(() =>
		expect(saveSettings).toHaveBeenCalledWith({
			smart_chat: expect.objectContaining({ cooldown: 18, autonomy: true }),
		}),
	);
});
