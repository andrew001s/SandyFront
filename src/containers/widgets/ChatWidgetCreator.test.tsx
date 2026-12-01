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

	it('updates sample messages when selecting a shape', () => {
		render(<ChatWidgetCreator />);

		fireEvent.click(screen.getByRole('button', { name: 'Globo' }));

		expect(screen.getByText('¡Hola, chat!').parentElement).toHaveStyle({
			borderRadius: '24px 24px 24px 4px',
		});
	});

	it('reflects border width and color in the preview', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Grosor del borde'), { target: { value: '3' } });
		fireEvent.change(screen.getByLabelText('Color del borde'), { target: { value: '#ff6688' } });

		expect(screen.getByText('¡Hola, chat!').parentElement).toHaveStyle({
			borderWidth: '3px',
			borderColor: '#ff6688',
		});
	});

	it('shows the selected decorative icon on preview messages', () => {
		render(<ChatWidgetCreator />);

		fireEvent.click(screen.getByRole('button', { name: 'Estrella' }));

		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });
		expect(screen.getByRole('button', { name: 'Estrella' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(preview.querySelectorAll('[aria-label="Icono decorativo: Estrella"]')).toHaveLength(2);
	});

	it('removes the decorative icon when choosing no icon', () => {
		render(<ChatWidgetCreator />);
		fireEvent.click(screen.getByRole('button', { name: 'Estrella' }));
		fireEvent.click(screen.getByRole('button', { name: 'Sin icono' }));

		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });
		expect(screen.getByRole('button', { name: 'Sin icono' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(preview.querySelectorAll('[aria-label^="Icono decorativo:"]')).toHaveLength(0);
		expect(screen.getByRole('button', { name: 'Esquina superior derecha' })).toBeDisabled();
	});

	it('moves the icon to the selected position', () => {
		render(<ChatWidgetCreator />);
		fireEvent.click(screen.getByRole('button', { name: 'Estrella' }));
		fireEvent.click(screen.getByRole('button', { name: 'Esquina inferior izquierda' }));

		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });
		const icon = preview.querySelector('[aria-label="Icono decorativo: Estrella"]');
		expect(screen.getByRole('button', { name: 'Esquina inferior izquierda' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(icon).toHaveStyle({ bottom: '-8px', left: '-8px', top: 'auto', right: 'auto' });
	});

	it('saves and restores the selected icon and position', async () => {
		const first = render(<ChatWidgetCreator />);
		fireEvent.click(screen.getByRole('button', { name: 'Estrella' }));
		fireEvent.click(screen.getByRole('button', { name: 'Esquina inferior izquierda' }));
		const saveButton = screen.getByRole('button', { name: 'Guardar widget' });
		await waitFor(() => expect(saveButton).toBeEnabled());
		fireEvent.click(saveButton);
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalled());
		first.unmount();

		render(<ChatWidgetCreator />);
		fireEvent.click(await screen.findByRole('button', { name: 'Abrir Noche estelar' }));

		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });
		expect(screen.getByRole('button', { name: 'Estrella' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(screen.getByRole('button', { name: 'Esquina inferior izquierda' })).toHaveAttribute(
			'aria-pressed',
			'true',
		);
		expect(preview.querySelectorAll('[aria-label="Icono decorativo: Estrella"]')).toHaveLength(2);
		expect(preview.querySelector('[aria-label="Icono decorativo: Estrella"]')).toHaveStyle({
			bottom: '-8px',
			left: '-8px',
		});
	});

	it('saves a widget to the account and restores it when reopened', async () => {
		const first = render(<ChatWidgetCreator />);
		fireEvent.change(screen.getByLabelText('Color de acento'), { target: { value: '#e879f9' } });
		const saveButton = screen.getByRole('button', { name: 'Guardar widget' });
		await waitFor(() => expect(saveButton).toBeEnabled());
		fireEvent.click(saveButton);
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalled());
		first.unmount();

		render(<ChatWidgetCreator />);
		fireEvent.click(await screen.findByRole('button', { name: 'Abrir Noche estelar' }));
		expect(screen.getByLabelText('Color de acento')).toHaveValue('#e879f9');
	});

	it('saves and restores the selected shape and border settings', async () => {
		const first = render(<ChatWidgetCreator />);
		fireEvent.click(screen.getByRole('button', { name: 'Globo' }));
		fireEvent.change(screen.getByLabelText('Grosor del borde'), { target: { value: '3' } });
		fireEvent.change(screen.getByLabelText('Color del borde'), { target: { value: '#ff6688' } });
		const saveButton = screen.getByRole('button', { name: 'Guardar widget' });
		await waitFor(() => expect(saveButton).toBeEnabled());
		fireEvent.click(saveButton);
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalled());
		first.unmount();

		render(<ChatWidgetCreator />);
		fireEvent.click(await screen.findByRole('button', { name: 'Abrir Noche estelar' }));

		expect(screen.getByRole('button', { name: 'Globo' })).toHaveAttribute('aria-pressed', 'true');
		expect(screen.getByLabelText('Grosor del borde')).toHaveValue('3');
		expect(screen.getByLabelText('Color del borde')).toHaveValue('#ff6688');
		expect(screen.getByText('¡Hola, chat!').parentElement).toHaveStyle({
			borderRadius: '24px 24px 24px 4px',
			borderWidth: '3px',
			borderColor: '#ff6688',
		});
	});
});
