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
			TestEventSource.current.emit('speech', {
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
});
