import { previewGift } from '@/api/sandycore';
import type { TikTokGift } from '@/api/sandycore';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Gift, Play } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { PreviewVoice } from './PreviewVoice';
import styles from './gifts.module.css';

export function GiftPreview({ gift }: { gift: TikTokGift }) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button variant='outline' className='mt-3' disabled={gift.cost === null}>
					<Play />
					Probar reacción
				</Button>
			</DialogTrigger>
			<DialogContent className='max-h-[90dvh] overflow-y-auto p-6 sm:max-w-md'>
				<DialogTitle>Probar reacción</DialogTitle>
				<DialogDescription>
					La prueba no consume diamantes. Tu proveedor de IA o de voz puede cobrar por el uso.
				</DialogDescription>
				<PreviewBody gift={gift} />
			</DialogContent>
		</Dialog>
	);
}
function PreviewBody({ gift }: { gift: TikTokGift }) {
	const [answer, setAnswer] = useState('');
	const [pending, setPending] = useState(false);
	const [error, setError] = useState('');
	const [count, setCount] = useState(1);
	const total = (gift.cost ?? 0) * count;
	const intensity =
		total >= 10000 ? 100 : total >= 1000 ? 90 : total >= 100 ? 75 : total >= 10 ? 50 : 30;
	const [viewer, setViewer] = useState('Carlos');
	const request = useRef<AbortController | null>(null);
	useEffect(() => () => request.current?.abort(), []);
	async function simulate() {
		if (request.current || gift.cost === null || !viewer.trim()) return;
		const controller = new AbortController();
		request.current = controller;
		setAnswer('');
		setPending(true);
		setError('');
		try {
			const result = await previewGift(
				{
					viewer: viewer.trim(),
					gift: gift.title,
					cost: gift.cost,
					count,
					enabled: gift.enabled,
					prompt: gift.prompt,
				},
				controller.signal,
			);
			if (controller.signal.aborted) return;
			setAnswer(result.text);
		} catch {
			if (!controller.signal.aborted)
				setError('No se pudo generar la reacción. Inténtalo de nuevo.');
		} finally {
			request.current = null;
			if (!controller.signal.aborted) setPending(false);
		}
	}
	return (
		<div className='space-y-5'>
			<div className='flex items-center gap-3'>
				<div
					data-busy={pending}
					className={`${styles.art} grid size-14 place-items-center rounded-xl bg-muted`}
				>
					{gift.image_url ? (
						<Image unoptimized src={gift.image_url} alt='' width={44} height={44} />
					) : (
						<Gift />
					)}
				</div>
				<div>
					<h3 className='font-semibold'>{gift.title}</h3>
					<p className='text-muted-foreground text-sm'>
						{gift.enabled && gift.prompt.trim()
							? 'Con tus instrucciones'
							: 'Agradecimiento automático'}
					</p>
				</div>
			</div>
			<div className='space-y-2'>
				<label htmlFor='preview-viewer' className='font-medium text-sm'>
					Nombre del espectador
				</label>
				<Input
					id='preview-viewer'
					disabled={pending}
					value={viewer}
					maxLength={64}
					onChange={(e) => {
						setViewer(e.target.value);
						setAnswer('');
					}}
				/>
			</div>
			<fieldset disabled={pending} className='space-y-2'>
				<legend className='font-medium text-sm'>Cantidad</legend>
				<div className='grid grid-cols-5 gap-2'>
					{[1, 5, 10, 50, 100].map((n) => (
						<Button
							key={n}
							type='button'
							className='px-1 tabular-nums'
							variant={n === count ? 'default' : 'outline'}
							aria-pressed={n === count}
							onClick={() => {
								setCount(n);
								setAnswer('');
							}}
						>
							{n}
						</Button>
					))}
				</div>
			</fieldset>
			<div className='space-y-2 text-sm tabular-nums'>
				<div className='flex justify-between'>
					<span>Valor total</span>
					<span>
						{total.toLocaleString()} {total === 1 ? 'diamante' : 'diamantes'}
					</span>
				</div>
				<div className='flex justify-between'>
					<span>Intensidad emocional</span>
					<span>{intensity}%</span>
				</div>
				<div aria-hidden='true' className='h-1.5 overflow-hidden rounded-full bg-muted'>
					<div
						className='h-full origin-left rounded-full bg-primary motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out'
						style={{ transform: `scaleX(${intensity / 100})` }}
					/>
				</div>
			</div>
			{answer && (
				<div className='space-y-3 rounded-lg bg-muted p-4' data-entrance='fade'>
					<p aria-live='polite' className='text-sm leading-relaxed'>
						{answer}
					</p>
					<PreviewVoice text={answer} />
				</div>
			)}
			{error && (
				<p role='alert' className='text-destructive text-sm'>
					{error}
				</p>
			)}
			<Button
				className='w-full'
				aria-busy={pending}
				disabled={pending || !viewer.trim()}
				onClick={simulate}
			>
				{pending ? 'Generando reacción…' : answer ? 'Generar otra' : 'Simular regalo'}
			</Button>
		</div>
	);
}
