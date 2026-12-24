'use client';
import { type ViewerMessage, useMessages } from '@/context/MessagesContext';
import { MessagesSquare, X } from 'lucide-react';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SiKick, SiTiktok, SiTwitch, SiYoutube } from 'react-icons/si';
const channels = {
	twitch: { name: 'Twitch', Icon: SiTwitch, color: 'text-violet-500' },
	tiktok: { name: 'TikTok', Icon: SiTiktok, color: 'text-foreground' },
	kick: { name: 'Kick', Icon: SiKick, color: 'text-green-700 dark:text-green-400' },
	youtube: { name: 'YouTube', Icon: SiYoutube, color: 'text-red-500' },
};
const filters = [
	{ name: 'Todos', Icon: MessagesSquare, color: 'text-current' },
	...Object.values(channels),
];
function Badge({ source }: { source: keyof typeof channels }) {
	const { name, Icon, color } = channels[source];
	return (
		<span title={name} className='mt-1 shrink-0'>
			<Icon role='img' aria-label={name} className={color} size={14} />
		</span>
	);
}
const ChatRow = memo(function ChatRow({ msg }: { msg: ViewerMessage }) {
	return (
		<div className='motion-safe:fade-in flex items-start gap-2 py-2 motion-safe:animate-in motion-safe:duration-500'>
			<Badge source={msg.source} />
			<span className='min-w-0 [overflow-wrap:anywhere]'>
				<strong className='mr-2 font-semibold'>{msg.user}</strong>
				{msg.content}
			</span>
			<time
				className='ml-auto shrink-0 pt-0.5 text-muted-foreground text-xs tabular-nums'
				dateTime={msg.timestamp}
			>
				{new Date(msg.timestamp).toLocaleTimeString([], {
					hour: '2-digit',
					minute: '2-digit',
				})}
			</time>
		</div>
	);
});
export function UnifiedChat({
	onClose,
	handle,
}: { onClose: () => void; handle?: React.ReactNode }) {
	const { viewers } = useMessages();
	const [filter, setFilter] = useState('Todos');
	const visible = useMemo(
		() => viewers.filter((msg) => filter === 'Todos' || channels[msg.source].name === filter),
		[viewers, filter],
	);
	const list = useRef<HTMLDivElement>(null);
	const following = useRef(true);

	useLayoutEffect(() => {
		const el = list.current;
		if (el && visible.length && following.current) el.scrollTop = el.scrollHeight;
	}, [visible]);
	return (
		<section
			id='studio-chat'
			aria-label='Chat unificado'
			className='flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl'
		>
			<header className='flex shrink-0 flex-wrap items-center justify-between gap-3 border-border border-b px-4 py-3'>
				{handle ?? (
					<h2 className='flex items-center gap-2 font-display font-semibold text-sm'>
						<MessagesSquare aria-hidden size={16} className='text-primary' />
						Chat unificado
					</h2>
				)}
				<button
					className='rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground'
					type='button'
					aria-label='Cerrar chat'
					onClick={onClose}
				>
					<X size={16} />
				</button>
				<div className='flex w-full gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1'>
					{filters.map(({ name, Icon, color }) => (
						<button
							type='button'
							key={name}
							aria-pressed={filter === name}
							onClick={() => {
								following.current = true;
								setFilter(name);
							}}
							className='flex flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 py-1.5 font-medium text-muted-foreground text-xs transition-colors hover:text-foreground aria-pressed:bg-background aria-pressed:text-primary aria-pressed:shadow-xs'
						>
							<Icon aria-hidden='true' size={16} className={color} />
							{name}
						</button>
					))}
				</div>
			</header>
			<div
				ref={list}
				onScroll={({ currentTarget: el }) => {
					following.current = el.scrollHeight - el.clientHeight - el.scrollTop <= 24;
				}}
				role='log'
				aria-label='Mensajes del directo'
				className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2 text-sm'
			>
				{visible.length === 0 && (
					<p className='grid h-full place-items-center text-muted-foreground text-xs'>
						Esperando mensajes del directo…
					</p>
				)}
				{visible.map((msg) => (
					<ChatRow key={msg.id} msg={msg} />
				))}
			</div>
		</section>
	);
}
