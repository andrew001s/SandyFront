'use client';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { GripVertical } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { UnifiedChat } from './UnifiedChat';

type Point = { left: number; top: number };
type Props = { open: boolean; side: 'left' | 'right'; onClose: () => void };

export function FloatingChat({ open, side, onClose }: Props) {
	const panel = useRef<HTMLDivElement>(null);
	const drag = useRef<(Point & { id: number }) | null>(null);
	const last = useRef<Point | undefined>(undefined);
	const reduced = useReducedMotion();
	const hidden = reduced ? { opacity: 0 } : { opacity: 0, x: 20, scale: 0.96 };
	const move = useCallback((left: number, top: number) => {
		const el = panel.current;
		if (!el) return;
		last.current = {
			left: Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8)),
			top: Math.max(8, Math.min(top, window.innerHeight - el.offsetHeight - 8)),
		};
		el.style.translate = `${last.current.left}px ${last.current.top}px`;
	}, []);
	useLayoutEffect(() => {
		if (!open) return;
		const fit = () => {
			const el = panel.current;
			if (!el) return;
			const mobile = window.innerWidth < 768;
			move(
				last.current?.left ??
					(mobile ? 12 : side === 'left' ? 96 : window.innerWidth - el.offsetWidth - 96),
				last.current?.top ?? (mobile ? window.innerHeight - el.offsetHeight - 84 : 88),
			);
		};
		fit();
		window.addEventListener('resize', fit);
		return () => {
			window.removeEventListener('resize', fit);
			drag.current = null;
		};
	}, [open, side, move]);
	if (typeof document === 'undefined') return null;
	return createPortal(
		<AnimatePresence>
			{open && (
				<motion.div
					key='floating-chat'
					ref={panel}
					initial={hidden}
					animate={{ opacity: 1, x: 0, scale: 1 }}
					exit={hidden}
					transition={{ duration: reduced ? 0 : 0.2, ease: 'easeOut' }}
					style={{ transition: 'none' }}
					className='pointer-events-auto fixed top-0 left-0 z-40 h-[min(60dvh,32rem)] w-[min(23rem,calc(100vw-24px))]'
				>
					<UnifiedChat
						onClose={onClose}
						handle={
							<button
								type='button'
								aria-label='Mover chat unificado'
								title='Arrastra o usa las flechas para mover el chat'
								className='flex min-w-0 flex-1 cursor-grab touch-none select-none items-center gap-2 rounded-lg py-2 font-display font-semibold text-sm active:cursor-grabbing'
								onPointerDown={(e) => {
									const point = last.current;
									if (e.button !== 0 || !point || drag.current) return;
									e.currentTarget.setPointerCapture(e.pointerId);
									drag.current = {
										id: e.pointerId,
										left: e.clientX - point.left,
										top: e.clientY - point.top,
									};
								}}
								onPointerMove={(e) => {
									const start = drag.current;
									if (start && e.pointerId === start.id)
										move(e.clientX - start.left, e.clientY - start.top);
								}}
								onLostPointerCapture={() => {
									drag.current = null;
								}}
								onKeyDown={(e) => {
									const point = last.current;
									if (!point) return;
									const step = e.shiftKey ? 48 : 12;
									const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
									const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
									if (dx || dy) {
										e.preventDefault();
										move(point.left + dx, point.top + dy);
									}
								}}
							>
								<GripVertical size={17} aria-hidden className='text-muted-foreground' />
								Chat unificado
							</button>
						}
					/>
				</motion.div>
			)}
		</AnimatePresence>,
		document.fullscreenElement ?? document.body,
	);
}
