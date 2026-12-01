import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatWidgetCreator } from './ChatWidgetCreator';

const mocks = vi.hoisted(() => ({
	getSettings: vi.fn(),
	saveSettings: vi.fn(),
	uploadWidgetImage: vi.fn(),
	deleteWidgetImage: vi.fn(),
	createWidgetAccessToken: vi.fn(),
	revokeWidgetAccessToken: vi.fn(),
	getToken: vi.fn(),
}));
let accountWidgets: unknown[] = [];

vi.mock('@/api/settings', () => ({
	getSettings: mocks.getSettings,
	saveSettings: mocks.saveSettings,
	uploadWidgetImage: mocks.uploadWidgetImage,
	deleteWidgetImage: mocks.deleteWidgetImage,
	createWidgetAccessToken: mocks.createWidgetAccessToken,
	revokeWidgetAccessToken: mocks.revokeWidgetAccessToken,
}));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ getToken: mocks.getToken, isLoaded: true, isSignedIn: true }),
}));

beforeEach(() => {
	accountWidgets = [];
	mocks.uploadWidgetImage.mockReset();
	mocks.deleteWidgetImage.mockReset().mockResolvedValue(undefined);
	mocks.createWidgetAccessToken.mockReset().mockResolvedValue('private-token');
	mocks.revokeWidgetAccessToken.mockReset().mockResolvedValue(undefined);
	mocks.getToken.mockResolvedValue('test-token');
	mocks.getSettings.mockImplementation(async () => ({
		settings: { chat_widgets: accountWidgets },
	}));
	mocks.saveSettings.mockImplementation(async (payload: { chat_widgets: unknown[] }) => {
		accountWidgets = payload.chat_widgets;
		return { settings: payload };
	});
});

afterEach(() => vi.unstubAllGlobals());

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

	it('changes the background color of each sample message', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Color de fondo del mensaje'), {
			target: { value: '#f4d58d' },
		});

		expect(screen.getByText('¡Hola, chat!').parentElement).toHaveStyle({
			backgroundColor: '#f4d58d',
		});
	});

	it('changes the text color of each sample message', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Color del texto del mensaje'), {
			target: { value: '#352d55' },
		});

		expect(screen.getByText('¡Hola, chat!')).toHaveStyle({ color: '#352d55' });
	});

	it('changes the username color independently from the message text', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Color del nombre de usuario'), {
			target: { value: '#fb7185' },
		});

		expect(screen.getByText('Luna')).toHaveStyle({ color: '#fb7185' });
		expect(screen.getByText('¡Hola, chat!')).toHaveStyle({ color: '#f8f7ff' });
	});

	it('shows the selected pronouns next to the sample username', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Pronombres del mensaje'), {
			target: { value: 'they/them' },
		});

		expect(screen.getAllByText('(they/them)', { selector: 'span' })).toHaveLength(2);
	});

	it('lets me set a different badge color for each chat role', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Rol de la insignia'), {
			target: { value: 'Moderador' },
		});
		fireEvent.change(screen.getByLabelText('Color de la insignia'), {
			target: { value: '#22aa55' },
		});

		expect(screen.getByText('Moderador', { selector: 'span' })).toHaveStyle({
			backgroundColor: '#22aa55',
		});
		expect(screen.getByText('Suscriptora', { selector: 'span' })).toHaveStyle({
			backgroundColor: '#8b7cff',
		});
	});

	it('changes the chat font in the preview', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Tipografía del chat'), {
			target: { value: 'display' },
		});

		expect(
			screen.getByRole('region', { name: 'Vista previa del widget' }).querySelector('article'),
		).toHaveStyle({
			fontFamily: 'var(--font-display)',
		});
	});

	it('changes the sample message text size in the preview', () => {
		render(<ChatWidgetCreator />);

		fireEvent.change(screen.getByLabelText('Tamaño del mensaje'), {
			target: { value: '21' },
		});

		expect(screen.getByText('¡Hola, chat!')).toHaveStyle({ fontSize: '21px' });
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

	it('uploads, previews, replaces, and removes a decorative image', async () => {
		mocks.uploadWidgetImage
			.mockResolvedValueOnce({
				image_url: '/widget-assets/token-first',
				asset_path: 'account/widget/one.png',
			})
			.mockResolvedValueOnce({
				image_url: '/widget-assets/token-second',
				asset_path: 'account/widget/two.png',
			});
		render(<ChatWidgetCreator />);
		const input = screen.getByLabelText('Imagen decorativa');
		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });

		const firstFile = new File(['image-1'], 'one.png', { type: 'image/png' });
		fireEvent.change(input, { target: { files: [firstFile] } });
		await waitFor(() => expect(mocks.uploadWidgetImage).toHaveBeenCalledTimes(1));
		expect(mocks.uploadWidgetImage).toHaveBeenLastCalledWith(firstFile, expect.any(String), {
			token: 'test-token',
		});
		expect(preview.querySelectorAll('img[src="/widget-assets/token-first"]')).toHaveLength(2);
		fireEvent.change(input, {
			target: { files: [new File(['image-2'], 'two.png', { type: 'image/png' })] },
		});
		await waitFor(() => expect(mocks.uploadWidgetImage).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(mocks.deleteWidgetImage).toHaveBeenCalledTimes(1));
		expect(mocks.deleteWidgetImage).toHaveBeenLastCalledWith('account/widget/one.png', {
			token: 'test-token',
		});
		expect(preview.querySelectorAll('img[src="/widget-assets/token-second"]')).toHaveLength(2);
		fireEvent.click(screen.getByRole('button', { name: 'Quitar imagen' }));
		await waitFor(() => expect(mocks.deleteWidgetImage).toHaveBeenCalledTimes(2));
		expect(mocks.deleteWidgetImage).toHaveBeenLastCalledWith('account/widget/two.png', {
			token: 'test-token',
		});
		expect(preview.querySelectorAll('img')).toHaveLength(0);
	});

	it('resizes the decorative image in the preview', async () => {
		mocks.uploadWidgetImage.mockResolvedValueOnce({
			image_url: '/widget-assets/image',
			asset_path: 'account/widget/image.png',
		});
		render(<ChatWidgetCreator />);
		fireEvent.change(screen.getByLabelText('Imagen decorativa'), {
			target: { files: [new File(['image'], 'image.png', { type: 'image/png' })] },
		});
		await waitFor(() => expect(mocks.uploadWidgetImage).toHaveBeenCalledTimes(1));
		fireEvent.change(screen.getByLabelText('Tamaño de la imagen'), {
			target: { value: '72' },
		});

		expect(
			screen.getByRole('region', { name: 'Vista previa del widget' }).querySelector('img'),
		).toHaveStyle({
			width: '72px',
			height: '72px',
		});
	});

	it('saves a widget to the account and restores it when reopened', async () => {
		mocks.saveSettings.mockClear();
		const first = render(<ChatWidgetCreator />);
		fireEvent.change(screen.getByLabelText('Color de acento'), { target: { value: '#e879f9' } });
		const saveButton = screen.getByRole('button', { name: 'Guardar widget' });
		await waitFor(() => expect(saveButton).toBeEnabled());
		fireEvent.click(saveButton);
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalledTimes(1));
		const savedWidgetId = (accountWidgets[0] as { id: string }).id;
		first.unmount();

		render(<ChatWidgetCreator />);
		fireEvent.click(await screen.findByRole('button', { name: 'Abrir Noche estelar' }));
		const accentColor = screen.getByLabelText('Color de acento');
		expect(accentColor).toHaveValue('#e879f9');
		fireEvent.change(accentColor, { target: { value: '#44aa88' } });
		fireEvent.click(screen.getByRole('button', { name: 'Guardar widget' }));
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalledTimes(2));
		expect(accountWidgets).toHaveLength(1);
		expect(accountWidgets[0]).toEqual(
			expect.objectContaining({ id: savedWidgetId, accentColor: '#44aa88' }),
		);
	});

	it('generates and revokes a private overlay URL for a saved widget', async () => {
		render(<ChatWidgetCreator />);
		const saveButton = screen.getByRole('button', { name: 'Guardar widget' });
		await waitFor(() => expect(saveButton).toBeEnabled());
		fireEvent.click(saveButton);
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalled());

		fireEvent.click(screen.getByRole('button', { name: 'Generar enlace privado' }));
		await waitFor(() => expect(mocks.createWidgetAccessToken).toHaveBeenCalledTimes(1));
		expect((screen.getByLabelText('URL privada del widget') as HTMLInputElement).value).toContain(
			'/chat-widgets/overlay/private-token',
		);
		fireEvent.click(screen.getByRole('button', { name: 'Revocar enlace privado' }));
		await waitFor(() => expect(mocks.revokeWidgetAccessToken).toHaveBeenCalledTimes(1));
		expect(screen.queryByLabelText('URL privada del widget')).not.toBeInTheDocument();
	});

	it('saves and restores the uploaded image with its private asset path', async () => {
		mocks.uploadWidgetImage.mockResolvedValueOnce({
			image_url: 'https://storage.example/signed/image.png?token=private',
			asset_path: 'account/widget/0123456789abcdef0123456789abcdef.png',
		});
		const first = render(<ChatWidgetCreator />);
		fireEvent.change(screen.getByLabelText('Imagen decorativa'), {
			target: { files: [new File(['decor'], 'decor.png', { type: 'image/png' })] },
		});
		await waitFor(() => expect(mocks.uploadWidgetImage).toHaveBeenCalledTimes(1));
		const saveButton = screen.getByRole('button', { name: 'Guardar widget' });
		await waitFor(() => expect(saveButton).toBeEnabled());
		fireEvent.click(saveButton);
		await waitFor(() => expect(mocks.saveSettings).toHaveBeenCalled());
		expect(mocks.saveSettings).toHaveBeenCalledWith(
			expect.objectContaining({
				chat_widgets: [
					expect.objectContaining({
						imageUrl: 'https://storage.example/signed/image.png?token=private',
						imageAssetPath: 'account/widget/0123456789abcdef0123456789abcdef.png',
					}),
				],
			}),
			{ token: 'test-token' },
		);
		first.unmount();

		render(<ChatWidgetCreator />);
		fireEvent.click(await screen.findByRole('button', { name: 'Abrir Noche estelar' }));
		const preview = screen.getByRole('region', { name: 'Vista previa del widget' });
		await waitFor(() =>
			expect(
				preview.querySelectorAll(
					'img[src="https://storage.example/signed/image.png?token=private"]',
				),
			).toHaveLength(2),
		);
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
