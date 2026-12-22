import { backendClient } from '@/api/backendClient';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PermanentMemory } from './PermanentMemory';
vi.mock('@/api/backendClient', () => ({
	backendClient: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
const path = '/ai/memory/permanent/entries';
const entries = [
	{ id: 'a', text: 'Juego Zelda', category: 'creator', active: true },
	{ id: 'b', text: 'Le gusta el café', category: 'viewer', viewer: 'twitch:123', active: false },
];
const quota = { total: 50, viewer: 3, recall: 3 };
beforeEach(() => {
	vi.resetAllMocks();
	vi.mocked(backendClient.get).mockResolvedValueOnce({
		data: { count: 2, plan: 'free', plans: { free: quota, plus: quota } },
	});
});
async function open() {
	render(<PermanentMemory options={{ enabled: false }} update={vi.fn()} />);
	fireEvent.click(await screen.findByRole('button', { name: 'Gestionar recuerdos' }));
	return within(await screen.findByRole('dialog', { name: 'Mis recuerdos' }));
}
it('abre y cierra el gestor incluso con la memoria apagada', async () => {
	vi.mocked(backendClient.get).mockResolvedValue({ data: entries });
	const modal = await open();
	fireEvent.keyDown(modal.getByText('Mis recuerdos'), { key: 'Escape' });
	await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

async function loaded() {
	vi.mocked(backendClient.get).mockResolvedValue({ data: entries });
	const modal = await open();
	await modal.findByText('Juego Zelda');
	return modal;
}
it('muestra los recuerdos y el consumo', async () => {
	const modal = await loaded();
	expect(modal.getByText('2 de 50 recuerdos')).toBeVisible();
	expect(modal.getByText('Le gusta el café')).toBeVisible();
	expect(modal.getByText(/twitch:123/)).toBeVisible();
});

it('busca por contenido sin distinguir mayúsculas', async () => {
	const modal = await loaded();
	fireEvent.change(modal.getByRole('searchbox'), { target: { value: 'ZELDA' } });
	expect(modal.queryByText('Le gusta el café')).toBeNull();
	expect(modal.getByText('Juego Zelda')).toBeVisible();
});

it('filtra por categoría y vuelve a todos', async () => {
	const modal = await loaded();
	fireEvent.click(modal.getByRole('button', { name: 'Espectadores' }));
	expect(modal.queryByText('Juego Zelda')).toBeNull();
	expect(modal.getByText('Le gusta el café')).toBeVisible();
	fireEvent.click(modal.getByRole('button', { name: 'Todos' }));
	expect(modal.getByText('Juego Zelda')).toBeVisible();
});

async function edit() {
	const modal = await loaded();
	fireEvent.click(modal.getAllByRole('button', { name: 'Editar recuerdo' })[0]);
	fireEvent.change(modal.getByRole('textbox'), { target: { value: 'Juego Halo' } });
	return modal;
}
it('cancela una edición sin modificar el recuerdo', async () => {
	const modal = await edit();
	fireEvent.click(modal.getByText('Cancelar'));
	expect(modal.getByText('Juego Zelda')).toBeVisible();
	expect(backendClient.patch).not.toHaveBeenCalled();
});

it('guarda la edición en la cuenta', async () => {
	vi.mocked(backendClient.patch).mockResolvedValue({ data: { count: 2 } });
	const modal = await edit();
	fireEvent.click(modal.getByText('Guardar'));
	expect(await modal.findByText('Juego Halo')).toBeVisible();
	expect(backendClient.patch).toHaveBeenCalledWith(`${path}/a`, { text: 'Juego Halo' });
});

it('desactiva y reactiva sin eliminar', async () => {
	vi.mocked(backendClient.patch).mockResolvedValue({ data: { count: 2 } });
	const modal = await loaded();
	const control = modal.getAllByRole('switch')[0];
	for (const active of [false, true]) {
		fireEvent.click(control);
		await waitFor(() => expect(control).toHaveAttribute('aria-checked', String(active)));
		expect(backendClient.patch).toHaveBeenLastCalledWith(`${path}/a`, { active });
		expect(modal.getByText('2 de 50 recuerdos')).toBeVisible();
	}
});

async function remove() {
	const modal = await loaded();
	fireEvent.click(modal.getAllByRole('button', { name: 'Eliminar recuerdo' })[0]);
	return modal;
}
it('permite cancelar el borrado antes de enviarlo', async () => {
	const modal = await remove();
	expect(modal.getByText('Sí, eliminar')).toBeVisible();
	fireEvent.click(modal.getByText('Cancelar'));
	expect(backendClient.delete).not.toHaveBeenCalled();
	expect(modal.getByText('Juego Zelda')).toBeVisible();
});

it('elimina solo el recuerdo elegido y actualiza ambos contadores', async () => {
	vi.mocked(backendClient.delete).mockResolvedValue({ data: { count: 1 } });
	const modal = await remove();
	fireEvent.click(modal.getByText('Sí, eliminar'));
	await waitFor(() => expect(modal.queryByText('Juego Zelda')).toBeNull());
	expect(backendClient.delete).toHaveBeenCalledWith(`${path}/a`);
	expect(screen.getAllByText('1 de 50 recuerdos')).toHaveLength(2);
	expect(modal.getByText('Le gusta el café')).toBeVisible();
});

it('muestra carga, error y lista vacía tras reintentar', async () => {
	let rejectLoad: (error: Error) => void = vi.fn();
	vi.mocked(backendClient.get)
		.mockImplementationOnce(
			() =>
				new Promise((_, reject) => {
					rejectLoad = reject;
				}),
		)
		.mockResolvedValue({ data: [] });
	const modal = await open();
	expect(modal.getByText('Cargando recuerdos…')).toBeVisible();
	rejectLoad(new Error('offline'));
	expect(await modal.findByRole('alert')).toHaveTextContent('No se pudieron cargar');
	fireEvent.click(modal.getByText('Reintentar'));
	expect(await modal.findByText('Todavía no hay recuerdos guardados.')).toBeVisible();
});
