import { backendClient } from '@/api/backendClient';
import { type Limits, MemoryPlans } from '@/components/support/MemoryPlans';
import { useEffect, useState } from 'react';
import { MemoryManager, categories } from './MemoryManager';
type Usage = { count: number; plan: 'free' | 'plus'; plans: Limits };
import type { MemoryOptions } from '@/api/settings';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

export function PermanentMemory({
	options,
	update,
}: { options: MemoryOptions; update: (v: MemoryOptions) => void }) {
	const [deletion, setDeletion] = useState<'idle' | 'ask' | 'pending' | 'error'>('idle');
	async function clear() {
		setDeletion('pending');
		try {
			await backendClient.delete('/ai/memory/permanent');
			setUsage((value) => (value ? { ...value, count: 0 } : value));
			setDeletion('idle');
		} catch {
			setDeletion('error');
		}
	}
	const [usage, setUsage] = useState<Usage>();
	const [attempt, setAttempt] = useState(0);
	const [failedAttempt, setFailedAttempt] = useState<number>();
	useEffect(() => {
		const controller = new AbortController();
		backendClient
			.get<Usage>('/ai/memory/permanent', { signal: controller.signal })
			.then(({ data }) => {
				if (!controller.signal.aborted) setUsage(data);
			})
			.catch(() => {
				if (!controller.signal.aborted) setFailedAttempt(attempt);
			});
		return () => controller.abort();
	}, [attempt]);
	return (
		<section className='space-y-5 rounded-xl border border-border/70 bg-background/50 p-4 sm:p-5'>
			<div className='flex items-start justify-between gap-4'>
				<div>
					<h3 className='font-semibold text-base'>Memoria permanente</h3>
					<p className='mt-1 max-w-prose text-muted-foreground text-sm leading-relaxed'>
						Todos tus personajes comparten los recuerdos de tu cuenta. Al activarla, Sandy Studio
						procesa las transcripciones incluso si usas IA local. El modelo elegido recibe los
						recuerdos relevantes. Desactivarla conserva lo guardado.
					</p>
				</div>
				<Switch
					aria-label='Memoria permanente'
					checked={options.enabled}
					onCheckedChange={(enabled) => update({ ...options, enabled })}
				/>
			</div>
			{options.enabled && (
				<div className='grid gap-x-6 gap-y-3 border-border border-t pt-4 sm:grid-cols-2'>
					{(Object.keys(categories) as (keyof typeof categories)[]).map((key) => (
						<label
							key={key}
							htmlFor={`memory-${key}`}
							className='flex items-center justify-between gap-2 text-sm'
						>
							{categories[key]}
							<Switch
								id={`memory-${key}`}
								aria-label={categories[key]}
								checked={options[key] ?? true}
								onCheckedChange={(checked) => update({ ...options, [key]: checked })}
							/>
						</label>
					))}
				</div>
			)}
			{usage ? (
				<div className='space-y-2'>
					<div className='flex flex-wrap justify-between gap-2 text-sm'>
						<span>Tu plan · {usage.plan === 'plus' ? 'Plus' : 'Free'}</span>
						<span className='tabular-nums'>
							{usage.count} de {usage.plans[usage.plan].total} recuerdos
						</span>
					</div>
					<progress
						aria-label='Recuerdos guardados'
						className='block h-1.5 w-full accent-primary'
						max={usage.plans[usage.plan].total}
						value={usage.count}
					/>
				</div>
			) : (
				<div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm'>
					<output>
						{failedAttempt === attempt
							? 'No se pudo consultar el uso de memoria.'
							: 'Consultando tu plan…'}
					</output>
					{failedAttempt === attempt && (
						<Button
							type='button'
							size='sm'
							variant='outline'
							onClick={() => setAttempt((value) => value + 1)}
						>
							Reintentar
						</Button>
					)}
				</div>
			)}
			{usage && (
				<MemoryManager
					onCount={(count) => setUsage((value) => (value ? { ...value, count } : value))}
					limit={usage.plans[usage.plan].total}
				/>
			)}
			<MemoryPlans plans={usage?.plans} />
			{usage &&
				usage.count > 0 &&
				(deletion === 'idle' ? (
					<Button type='button' variant='outline' size='sm' onClick={() => setDeletion('ask')}>
						Borrar memoria permanente
					</Button>
				) : (
					<div className='space-y-2'>
						<p className='text-sm'>
							Se borrarán los recuerdos de todos tus personajes. El historial temporal se
							conservará. No podrás deshacerlo.
						</p>
						{deletion === 'error' && <p role='alert'>No se pudieron borrar los recuerdos.</p>}
						<div className='flex flex-wrap gap-2'>
							<Button
								type='button'
								size='sm'
								disabled={deletion === 'pending'}
								variant='destructive'
								onClick={clear}
							>
								Sí, borrar recuerdos
							</Button>
							<Button
								type='button'
								size='sm'
								variant='ghost'
								disabled={deletion === 'pending'}
								onClick={() => setDeletion('idle')}
							>
								Cancelar
							</Button>
						</div>
					</div>
				))}
		</section>
	);
}
