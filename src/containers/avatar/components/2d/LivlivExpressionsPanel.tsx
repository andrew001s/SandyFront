'use client';

import { Button } from '@/components/ui/button';
import { ExpressionConfiguration } from '@/containers/avatar/components/common/ExpressionConfiguration';
import { ExpressionHotkeyStatus } from '@/containers/avatar/components/common/ExpressionHotkey';
import { avatar2dManager } from '@/lib/avatar2d/avatar2dManager';
import {
	type LivlivExpression,
	getLivlivExpressions,
	subscribeLivlivExpressions,
} from '@/lib/avatar2d/livlivExpressions';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { Box, Smile, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export function LivlivExpressionsPanel({ onClose }: { onClose: () => void }) {
	const [expressions, setExpressions] = useState<LivlivExpression[]>(getLivlivExpressions());
	const [activeExpressions, setActiveExpressions] = useState(
		avatar2dManager.getState().live2d.activeExpressions ?? [],
	);

	useEffect(() => {
		const unsubscribeExpressions = subscribeLivlivExpressions(setExpressions);
		const unsubscribeAvatar = avatar2dManager.subscribe((state) => {
			setActiveExpressions(state.live2d.activeExpressions ?? []);
		});
		return () => {
			unsubscribeExpressions();
			unsubscribeAvatar();
		};
	}, []);

	return (
		<motion.div
			initial={{ opacity: 0, scale: 0.96, x: 20 }}
			animate={{ opacity: 1, scale: 1, x: 0 }}
			exit={{ opacity: 0, scale: 0.96, x: 20 }}
			transition={{ duration: 0.2, ease: 'easeOut' }}
			className='pointer-events-auto absolute right-3 bottom-20 left-3 z-30 max-h-[calc(100%-6rem)] overflow-y-auto md:top-4 md:right-20 md:bottom-auto md:left-auto md:max-h-[calc(100%-2rem)]'
		>
			<div className='flex w-full max-w-[calc(100vw-1.5rem)] flex-col gap-3 rounded-2xl border border-border/80 bg-background p-3.5 shadow-lg md:w-84'>
				<div className='flex items-center justify-between border-border/60 border-b pb-2'>
					<div className='flex items-center gap-2'>
						<div className='flex size-6 items-center justify-center rounded-lg bg-primary/10 text-primary'>
							<Sparkles className='size-3.5' />
						</div>
						<span className='font-semibold text-foreground text-xs'>Expresiones LivLiv</span>
					</div>
					<Button
						variant='ghost'
						size='icon'
						onClick={onClose}
						aria-label='Cerrar'
						className='size-6'
					>
						<X className='size-3.5' />
					</Button>
				</div>
				{expressions.length === 0 ? (
					<div className='flex flex-col items-center gap-2 rounded-xl border border-border/60 border-dashed bg-muted/20 p-5 text-center'>
						<Box className='size-5 text-primary' />
						<p className='font-semibold text-foreground text-xs'>
							Este modelo no incluye expresiones
						</p>
						<p className='text-[11px] text-muted-foreground'>
							Carga un modelo LivLiv con expresiones para activarlas.
						</p>
					</div>
				) : (
					<div className='space-y-2'>
						{activeExpressions.length > 0 && (
							<div className='flex justify-end'>
								<button
									type='button'
									onClick={() => avatar2dManager.setLive2dExpression(null)}
									className='font-medium text-[11px] text-primary hover:underline'
								>
									Apagar expresión
								</button>
							</div>
						)}
						{expressions.map((expression) => {
							const active = activeExpressions.includes(expression.id);
							return (
								<div key={expression.id} className='flex min-w-0 items-center gap-2'>
									<button
										type='button'
										role='switch'
										aria-checked={active}
										onClick={() =>
											avatar2dManager.setLive2dExpression(active ? null : expression.id)
										}
										className={cn(
											'group flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
											active
												? 'border-primary/80 bg-primary/15 font-semibold text-primary shadow-xs'
												: 'border-border/60 bg-muted/30 text-foreground hover:bg-muted/70',
										)}
									>
										<div className='flex min-w-0 items-center gap-1.5'>
											<Smile
												className={cn(
													'size-3.5 shrink-0 transition-colors',
													active
														? 'text-primary'
														: 'text-muted-foreground group-hover:text-primary',
												)}
											/>
											<span className='min-w-0'>
												<span className='block truncate'>{expression.label}</span>
												<span className='block text-[10px] text-muted-foreground'>
													{active ? 'Activa' : 'Apagada'}
												</span>
											</span>
										</div>
										<div
											aria-hidden='true'
											className={cn(
												'relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full p-0.5 transition-colors',
												active ? 'bg-primary' : 'bg-muted-foreground/30',
											)}
										>
											<span
												className={cn(
													'block size-2.5 rounded-full bg-white shadow-xs transition-transform',
													active ? 'translate-x-2.5' : 'translate-x-0',
												)}
											/>
										</div>
									</button>
									<ExpressionConfiguration
										scope='live2d'
										id={expression.id}
										label={expression.label}
									/>
								</div>
							);
						})}
					</div>
				)}
				<ExpressionHotkeyStatus compact />
			</div>
		</motion.div>
	);
}
