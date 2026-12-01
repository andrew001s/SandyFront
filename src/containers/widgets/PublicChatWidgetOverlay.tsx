'use client';

import { getBackendUrl } from '@/api/backendClient';
import type { SavedChatWidget } from '@/api/settings';
import { Heart, Sparkles, Star } from 'lucide-react';
import Image from 'next/image';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';

type ChatLine = { id: string; username: string; text: string; role: string | null };
type PublicWidgetResponse = { widget: SavedChatWidget };
type StreamTokenResponse = { token: string };

const iconPositionStyles: Record<string, React.CSSProperties> = {
	'top-left': { top: -8, left: -8 },
	'top-right': { top: -8, right: -8 },
	'bottom-left': { bottom: -8, left: -8 },
	'bottom-right': { bottom: -8, right: -8 },
};

const fontFamilies: Record<NonNullable<SavedChatWidget['fontStyle']>, string> = {
	sans: 'var(--font-sans)',
	display: 'var(--font-display)',
	geist: 'var(--font-geist-sans)',
	mono: 'var(--font-geist-mono)',
	unbounded: 'var(--font-unbounded)',
};

function parseChatLine(line: string, id: string, role: string | null): ChatLine | null {
	const separator = line.indexOf(':');
	if (separator < 1) return null;
	const username = line.slice(0, separator).trim();
	const text = line.slice(separator + 1).trim();
	return username && text ? { id, username, text, role } : null;
}

function getRoleLabel(role: string | null): string | null {
	if (!role) return null;
	switch (role.toLowerCase()) {
		case 'moderator':
		case 'mod':
			return 'Moderador';
		case 'subscriber':
			return 'Suscriptora';
		case 'vip':
			return 'VIP';
		case 'broadcaster':
			return 'Creador';
		default:
			return role;
	}
}

export function PublicChatWidgetOverlay({ accessToken }: { accessToken: string }) {
	const [widget, setWidget] = useState<SavedChatWidget | null>(null);
	const [error, setError] = useState(false);
	const [messages, setMessages] = useState<ChatLine[]>([]);
	const connectionId = useRef(0);

	useEffect(() => {
		const previousHtmlBackground = document.documentElement.style.background;
		const previousBodyBackground = document.body.style.background;
		document.documentElement.style.background = 'transparent';
		document.body.style.background = 'transparent';
		let cancelled = false;
		let source: EventSource | null = null;
		let retryTimer: ReturnType<typeof setTimeout> | undefined;
		let refreshTimer: ReturnType<typeof setTimeout> | undefined;
		let listenerRetryTimer: ReturnType<typeof setTimeout> | undefined;
		let listenersStarted = false;

		const loadWidget = async () => {
			const response = await fetch(
				`${getBackendUrl()}/chat-widgets/public/${encodeURIComponent(accessToken)}`,
				{ cache: 'no-store', credentials: 'omit' },
			);
			if (!response.ok) throw new Error('Widget privado inválido');
			const data = (await response.json()) as PublicWidgetResponse;
			if (!data.widget || typeof data.widget.id !== 'string') throw new Error('Widget inválido');
			if (!cancelled) setWidget(data.widget);
		};

		const startChatListeners = async () => {
			// Chat overlay needs incoming messages even while the avatar/emission
			// services are stopped. This endpoint starts platform readers only.
			const response = await fetch(
				`${getBackendUrl()}/chat-widgets/public/${encodeURIComponent(accessToken)}/start-listeners`,
				{ method: 'POST', cache: 'no-store', credentials: 'omit' },
			);
			if (!response.ok) return;
			const result = (await response.json()) as { listeners?: Record<string, string> };
			listenersStarted = Object.values(result.listeners ?? {}).includes('listening');
		};

		const openStream = async () => {
			const id = ++connectionId.current;
			try {
				if (!listenersStarted) await startChatListeners();
				const response = await fetch(
					`${getBackendUrl()}/chat-widgets/public/${encodeURIComponent(accessToken)}/stream-token`,
					{ cache: 'no-store', credentials: 'omit' },
				);
				if (!response.ok) throw new Error('Enlace revocado o stream no disponible');
				const { token } = (await response.json()) as StreamTokenResponse;
				if (cancelled || id !== connectionId.current) return;
				const eventSource = new EventSource(
					`${getBackendUrl()}/stream?token=${encodeURIComponent(token)}`,
				);
				source = eventSource;
				refreshTimer = setTimeout(() => {
					if (source !== eventSource) return;
					eventSource.close();
					source = null;
					void openStream();
				}, 45_000);
				if (!listenersStarted) {
					const retryListener = async () => {
						if (cancelled || listenersStarted) return;
						try {
							await startChatListeners();
						} catch {
							// Keep retrying until at least one platform chat listener is ready.
						}
						if (!listenersStarted && !cancelled) {
							listenerRetryTimer = setTimeout(() => void retryListener(), 10_000);
						}
					};
					listenerRetryTimer = setTimeout(() => void retryListener(), 10_000);
				}
				eventSource.addEventListener('chat_widget_message', (event) => {
					try {
						const payload = JSON.parse((event as MessageEvent<string>).data) as {
							metadata?: { messages?: unknown; message_roles?: unknown };
							id?: string;
						};
						const chatLines = payload.metadata?.messages;
						if (!Array.isArray(chatLines)) return;
						const messageRoles = Array.isArray(payload.metadata?.message_roles)
							? payload.metadata.message_roles
							: [];
						const incoming = chatLines
							.map((line, index) =>
								typeof line === 'string'
									? parseChatLine(
											line,
											`${payload.id ?? Date.now()}-${index}`,
											typeof messageRoles[index] === 'string' ? messageRoles[index] : null,
										)
									: null,
							)
							.filter((line): line is ChatLine => line !== null);
						if (incoming.length) setMessages((current) => [...current, ...incoming].slice(-6));
					} catch {
						// Ignore malformed stream events; keep the overlay alive.
					}
				});
				eventSource.onerror = () => {
					eventSource.close();
					if (source === eventSource) source = null;
					if (refreshTimer) clearTimeout(refreshTimer);
					if (!cancelled) retryTimer = setTimeout(() => void openStream(), 3000);
				};
			} catch {
				if (!cancelled) {
					setError(true);
					retryTimer = setTimeout(() => void openStream(), 5000);
				}
			}
		};

		void loadWidget()
			.then(() => openStream())
			.catch(() => setError(true));
		return () => {
			cancelled = true;
			connectionId.current += 1;
			if (retryTimer) clearTimeout(retryTimer);
			if (refreshTimer) clearTimeout(refreshTimer);
			if (listenerRetryTimer) clearTimeout(listenerRetryTimer);
			source?.close();
			document.documentElement.style.background = previousHtmlBackground;
			document.body.style.background = previousBodyBackground;
		};
	}, [accessToken]);

	const cardStyle = useMemo<CSSProperties>(() => {
		if (!widget) return {};
		const radius =
			widget.messageShape === 'rectangular'
				? '0px'
				: widget.messageShape === 'bubble'
					? '24px 24px 24px 4px'
					: '12px';
		return {
			borderRadius: radius,
			border: `${widget.messageBorderWidth ?? 1}px solid ${widget.messageBorderColor ?? widget.accentColor}`,
			backgroundColor: widget.messageBackgroundColor ?? '#292333',
			color: widget.messageTextColor ?? '#f8f7ff',
			fontFamily: fontFamilies[widget.fontStyle ?? 'sans'],
			fontSize: `${widget.messageFontSize ?? 16}px`,
		};
	}, [widget]);

	if (!widget) {
		return error ? (
			<main aria-label='Widget no disponible' className='fixed inset-0 bg-transparent' />
		) : null;
	}

	const Decorative =
		widget.decorativeIcon === 'heart'
			? Heart
			: widget.decorativeIcon === 'sparkles'
				? Sparkles
				: Star;
	const positionStyle = iconPositionStyles[widget.iconPosition ?? 'top-right'];

	return (
		<main
			aria-label='Overlay del widget de chat'
			className='fixed inset-0 flex items-end overflow-hidden bg-transparent p-4'
			style={{ fontFamily: fontFamilies[widget.fontStyle ?? 'sans'] }}
		>
			<div className='flex w-full flex-col justify-end gap-3'>
				{messages.map((message) => (
					<article
						key={message.id}
						style={cardStyle}
						className='relative w-fit max-w-full px-4 py-3 shadow-lg'
					>
						{widget.decorativeIcon && (
							<span
								aria-hidden='true'
								style={{ ...positionStyle, color: widget.accentColor }}
								className='absolute rounded-full bg-inherit p-1 drop-shadow'
							>
								<Decorative size={18} />
							</span>
						)}
						{widget.imageUrl && (
							<Image
								alt=''
								src={widget.imageUrl}
								width={widget.imageSize ?? 40}
								height={widget.imageSize ?? 40}
								unoptimized
								style={positionStyle}
								className='pointer-events-none absolute object-contain drop-shadow-sm'
							/>
						)}
						<div className='mb-1 flex flex-wrap items-center gap-2'>
							<strong style={{ color: widget.usernameColor ?? widget.accentColor }}>
								{message.username}
							</strong>
							{getRoleLabel(message.role) && (
								<span
									className='rounded px-1.5 py-0.5 font-semibold text-white text-xs'
									style={{
										backgroundColor:
											widget.roleColors?.[getRoleLabel(message.role) ?? ''] ?? widget.accentColor,
									}}
								>
									{getRoleLabel(message.role)}
								</span>
							)}
							{widget.pronouns && widget.pronouns !== 'none' && (
								<span className='opacity-75'>({widget.pronouns})</span>
							)}
						</div>
						<p className='whitespace-pre-wrap break-words'>{message.text}</p>
					</article>
				))}
			</div>
		</main>
	);
}
