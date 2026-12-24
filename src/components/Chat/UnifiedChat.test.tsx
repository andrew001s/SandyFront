import { TerminalSandy } from '@/components/TerminalSandy/TerminalSandy';
import {
	type StudioActiveTool,
	StudioDock,
} from '@/containers/avatar/components/common/StudioDock';
import { MessagesProvider, type ViewerMessage, useMessages } from '@/context/MessagesContext';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
vi.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }));
vi.mock('@/hooks/useServiceStatus', () => ({ useServiceStatus: () => ({ serviceStatus: null }) }));
function Studio() {
	const [tool, setTool] = useState<StudioActiveTool>(null);
	return (
		<StudioDock
			mode='vrm'
			activeTool={tool}
			onToggleTool={setTool}
			isPlayingAudio={false}
			isFullscreen={false}
			onToggleFullscreen={vi.fn()}
			isHudVisible
			onToggleHud={vi.fn()}
			hasCustomBackground={false}
		/>
	);
}
let send: ReturnType<typeof useMessages>['addMessage'];
function Bridge() {
	send = useMessages().addMessage;
	return null;
}
function mount(open = true) {
	render(
		<MessagesProvider>
			<Bridge />
			<Studio />
			<TerminalSandy />
		</MessagesProvider>,
	);
	if (open) fireEvent.click(screen.getByRole('button', { name: 'Chat unificado' }));
}
function post(source: ViewerMessage['source'], id: string) {
	act(() =>
		send({
			id,
			type: 'viewer',
			source,
			user: 'Paz',
			content: id,
			timestamp: '2026-01-01T12:30:00Z',
		}),
	);
}

it('28 acceso al chat desde el dock de avatar', async () => {
	mount();
	post('twitch', 'hola');
	expect(screen.getByRole('log')).toHaveTextContent('hola');
	fireEvent.click(screen.getByRole('button', { name: 'Cerrar chat' }));
	expect(screen.getByRole('button', { name: 'Chat unificado' })).toHaveAttribute(
		'aria-pressed',
		'false',
	);
});

it('29 identifica las plataformas', async () => {
	mount();
	for (const [source, name] of [
		['tiktok', 'TikTok'],
		['kick', 'Kick'],
		['youtube', 'YouTube'],
		['twitch', 'Twitch'],
	] as const) {
		post(source, name);
		await waitFor(() => expect(screen.getByRole('img', { name })).toBeVisible());
	}
});

it('30 autor mensaje y hora', async () => {
	mount();
	post('youtube', 'saludos');
	const log = screen.getByRole('log');
	expect(log).toHaveTextContent('Paz');
	expect(log).toHaveTextContent('saludos');
	expect(log.querySelector('time')).toHaveAttribute('datetime', '2026-01-01T12:30:00Z');
});

it('31 filtra por plataforma', async () => {
	mount();
	post('kick', 'uno');
	post('tiktok', 'dos');
	fireEvent.click(screen.getByRole('button', { name: 'TikTok' }));
	expect(screen.getByRole('log')).not.toHaveTextContent('uno');
	expect(screen.getByRole('log')).toHaveTextContent('dos');
});

it('32 Todos conserva los mensajes recibidos durante el filtro', async () => {
	mount();
	post('kick', 'uno');
	fireEvent.click(screen.getByRole('button', { name: 'Kick' }));
	post('twitch', 'dos');
	fireEvent.click(screen.getByRole('button', { name: 'Todos' }));
	expect(screen.getByRole('log')).toHaveTextContent(/uno.*dos/);
});

it('33 el filtro no oculta las respuestas de IA en la bitácora', async () => {
	mount();
	fireEvent.click(screen.getByRole('button', { name: 'Kick' }));
	post('twitch', 'pregunta');
	act(() =>
		send({ type: 'chat', content: 'respuesta de Sandy', timestamp: new Date().toISOString() }),
	);
	expect(screen.getByText('respuesta de Sandy')).toBeVisible();
	expect(screen.getByRole('log')).not.toHaveTextContent('pregunta');
});

it('34 conserva solo los últimos 200 comentarios', async () => {
	mount();
	act(() => {
		for (let i = 0; i <= 200; i++) post('tiktok', `linea-${i}`);
	});
	const log = screen.getByRole('log');
	expect(log.querySelectorAll('time')).toHaveLength(200);
	expect(log).not.toHaveTextContent('linea-0');
	expect(log).toHaveTextContent('linea-200');
});

it('35 sigue mensajes nuevos', async () => {
	mount();
	const log = screen.getByRole('log');
	Object.defineProperty(log, 'scrollHeight', { value: 600 });
	post('kick', 'nuevo');
	expect(log.scrollTop).toBe(600);
});

it('36 respeta la lectura y reanuda al volver al final', async () => {
	mount();
	const log = screen.getByRole('log');
	Object.defineProperties(log, { scrollHeight: { value: 800 }, clientHeight: { value: 200 } });
	log.scrollTop = 100;
	fireEvent.scroll(log);
	post('youtube', 'primero');
	expect(log.scrollTop).toBe(100);
	log.scrollTop = 600;
	fireEvent.scroll(log);
	post('youtube', 'segundo');
	expect(log.scrollTop).toBe(800);
});

it('indica actividad con el panel cerrado', () => {
	mount(false);
	post('kick', 'nuevo');
	expect(screen.getByLabelText('Mensajes nuevos')).toBeInTheDocument();
	fireEvent.click(screen.getByRole('button', { name: 'Chat unificado' }));
	expect(screen.queryByLabelText('Mensajes nuevos')).toBeNull();
});
it('ordena por recepción aunque la moderación tarde y conserva microsegundos', () => {
	mount();
	act(() => {
		for (const [id, us] of [
			['segundo', '000002'],
			['primero', '000001'],
		]) {
			send({
				id,
				type: 'viewer',
				source: 'kick',
				user: 'Paz',
				content: id,
				timestamp: `2026-01-01T12:30:00.${us}+00:00`,
			});
		}
	});
	expect(screen.getByRole('log')).toHaveTextContent(/primero.*segundo/);
});
it('no vuelve a formatear mensajes anteriores al llegar uno nuevo', () => {
	mount();
	post('kick', 'uno');
	const spy = vi.spyOn(Date.prototype, 'toLocaleTimeString');
	try {
		post('kick', 'dos');
		expect(spy).toHaveBeenCalledTimes(1);
	} finally {
		spy.mockRestore();
	}
});
it('al cambiar filtro baja al final aunque el último mensaje sea el mismo', () => {
	mount();
	post('kick', 'primero');
	post('twitch', 'último');
	const log = screen.getByRole('log');
	Object.defineProperty(log, 'scrollHeight', { value: 800 });
	log.scrollTop = 30;
	fireEvent.scroll(log);
	fireEvent.click(screen.getByRole('button', { name: 'Twitch' }));
	expect(log.scrollTop).toBe(800);
});

it('mueve el widget con las flechas sin salir de la pantalla', () => {
	mount();
	const handle = screen.getByRole('button', { name: 'Mover chat unificado' });
	const panel = screen.getByRole('region', { name: 'Chat unificado' }).parentElement;
	const top = () => Number.parseFloat(panel?.style.translate.split(' ')[1] ?? '');
	const start = top();
	fireEvent.keyDown(handle, { key: 'ArrowDown' });
	expect(top()).toBe(start + 12);
	for (let i = 0; i < 5; i++) fireEvent.keyDown(handle, { key: 'ArrowUp', shiftKey: true });
	expect(top()).toBe(8);
});
