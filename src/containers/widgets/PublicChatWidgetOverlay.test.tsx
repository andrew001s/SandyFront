import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicChatWidgetOverlay } from './PublicChatWidgetOverlay';

class TestEventSource {
	static current: TestEventSource;
	listeners = new Map<string, (event: MessageEvent<string>) => void>();
	onerror: (() => void) | null = null;
	close = vi.fn();

	constructor() {
		TestEventSource.current = this;
	}

	addEventListener(name: string, listener: (event: MessageEvent<string>) => void) {
		this.listeners.set(name, listener);
	}

	emit(name: string, data: unknown) {
		this.listeners.get(name)?.({ data: JSON.stringify(data) } as MessageEvent<string>);
	}
}

beforeEach(() => {
	vi.stubGlobal('EventSource', TestEventSource);
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: string | URL | Request) => {
			const url = String(input);
			return {
				ok: true,
				json: async () =>
					url.endsWith('/stream-token')
						? { token: 'stream-token' }
						: {
								widget: {
									id: 'widget-1',
									name: 'Noche',
									accentColor: '#8b7cff',
									messageBackgroundColor: '#292333',
									messageTextColor: '#ffffff',
									usernameColor: '#f0abfc',
									roleColors: {
										Moderador: '#ff6688',
										Suscriptora: '#5bbbf4',
										VIP: '#eab308',
										Creador: '#37b8b0',
									},
									fontStyle: 'sans',
								},
							},
			} as Response;
		}),
	);
});

afterEach(() => vi.unstubAllGlobals());

describe('PublicChatWidgetOverlay', () => {
	it('renders incoming chat lines with the saved widget style', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);

		await waitFor(() => expect(TestEventSource.current).toBeDefined());
		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-1',
				metadata: { messages: ['Luna: ¡Hola, chat!'] },
			});
		});

		expect(await screen.findByText('Luna')).toBeInTheDocument();
		expect(screen.getByText('¡Hola, chat!')).toBeInTheDocument();
		expect(screen.getByText('¡Hola, chat!').parentElement).toHaveStyle({
			backgroundColor: '#292333',
			borderColor: '#8b7cff',
		});
	});

	it('renders the moderator badge with its saved color', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);
		await waitFor(() => expect(TestEventSource.current).toBeDefined());

		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-2',
				metadata: {
					messages: ['moderator: Hola, chat'],
					message_roles: ['moderator'],
				},
			});
		});

		const badge = await screen.findByText('Moderador');
		expect(badge).toHaveStyle({ backgroundColor: '#ff6688' });
	});

	it('does not render a role badge when the message has no role', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);
		await waitFor(() => expect(TestEventSource.current).toBeDefined());

		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-3',
				metadata: { messages: ['Luna: Buenas noches'] },
			});
		});

		expect(await screen.findByText('Buenas noches')).toBeInTheDocument();
		expect(screen.queryByText('Moderador')).not.toBeInTheDocument();
	});

	it('renders the subscriber badge with its saved color', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);
		await waitFor(() => expect(TestEventSource.current).toBeDefined());

		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-4',
				metadata: {
					messages: ['subscriber: Gracias por el stream'],
					message_roles: ['subscriber'],
				},
			});
		});

		const badge = await screen.findByText('Suscriptora');
		expect(badge).toHaveStyle({ backgroundColor: '#5bbbf4' });
	});

	it('renders the VIP badge with its saved color', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);
		await waitFor(() => expect(TestEventSource.current).toBeDefined());

		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-5',
				metadata: {
					messages: ['vip_user: ¡Vamos!'],
					message_roles: ['vip'],
				},
			});
		});

		const badge = await screen.findByText('VIP');
		expect(badge).toHaveStyle({ backgroundColor: '#eab308' });
	});

	it('renders the creator badge with its saved color', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);
		await waitFor(() => expect(TestEventSource.current).toBeDefined());

		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-6',
				metadata: {
					messages: ['streamer: Empezamos'],
					message_roles: ['broadcaster'],
				},
			});
		});

		const badge = await screen.findByText('Creador');
		expect(badge).toHaveStyle({ backgroundColor: '#37b8b0' });
	});

	it('keeps each role badge attached to its matching batched message', async () => {
		render(<PublicChatWidgetOverlay accessToken='private-token' />);
		await waitFor(() => expect(TestEventSource.current).toBeDefined());

		act(() => {
			TestEventSource.current.emit('chat_widget_message', {
				id: 'event-7',
				metadata: {
					messages: ['mod: Bienvenidos', 'sub: Hola a todos'],
					message_roles: ['moderator', 'subscriber'],
				},
			});
		});

		const moderatorBadge = await screen.findByText('Moderador');
		const subscriberBadge = screen.getByText('Suscriptora');
		expect(moderatorBadge.closest('article')).toHaveTextContent('Bienvenidos');
		expect(moderatorBadge.closest('article')).not.toHaveTextContent('Hola a todos');
		expect(subscriberBadge.closest('article')).toHaveTextContent('Hola a todos');
		expect(subscriberBadge.closest('article')).not.toHaveTextContent('Bienvenidos');
	});
});
