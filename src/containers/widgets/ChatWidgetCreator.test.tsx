import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatWidgetCreator } from './ChatWidgetCreator';

const mocks = vi.hoisted(() => ({
	getSettings: vi.fn(),
	saveSettings: vi.fn(),
	getToken: vi.fn(),
}));
let accountWidgets: unknown[] = [];

vi.mock('@/api/settings', () => ({
	getSettings: mocks.getSettings,
	saveSettings: mocks.saveSettings,
}));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ getToken: mocks.getToken, isLoaded: true, isSignedIn: true }),
}));

beforeEach(() => {
	accountWidgets = [];
	mocks.getToken.mockResolvedValue('test-token');
	mocks.getSettings.mockImplementation(async () => ({
		settings: { chat_widgets: accountWidgets },
	}));
	mocks.saveSettings.mockImplementation(async (payload: { chat_widgets: unknown[] }) => {
		accountWidgets = payload.chat_widgets;
		return { settings: payload };
	});
});

describe('ChatWidgetCreator', () => {
	it('creates from a starter design and reflects appearance changes in the editor', () => {
		render(<ChatWidgetCreator />);

		fireEvent.click(screen.getByRole('button', { name: 'Noche estelar' }));
		const accentColor = screen.getByLabelText('Color de acento');
		fireEvent.change(accentColor, { target: { value: '#e879f9' } });

		expect(screen.getByText('Tu mensaje aparecerá aquí')).toBeInTheDocument();
		expect(screen.getByText('Tu mensaje aparecerá aquí').parentElement).toHaveStyle({
			borderColor: '#e879f9',
		});
	});

	it('previews the design with sample chat messages', () => {
		render(<ChatWidgetCreator />);

		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });
		expect(preview).toHaveTextContent('¡Hola, chat!');
		expect(preview).toHaveTextContent('¿Qué tal el directo?');
	});

	it('saves a widget to the account and restores it when reopened', async () => {
		const first = render(<ChatWidgetCreator />);
		fireEvent.change(screen.getByLabelText('Color de acento'), { target: { value: '#e879f9' } });
		fireEvent.click(screen.getByRole('button', { name: 'Guardar widget' }));
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalled());
		first.unmount();

		render(<ChatWidgetCreator />);
		fireEvent.click(await screen.findByRole('button', { name: 'Abrir Noche estelar' }));
		expect(screen.getByLabelText('Color de acento')).toHaveValue('#e879f9');
	});
});
