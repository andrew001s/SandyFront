import { previewSocial } from '@/api/sandycore';
import type { SocialSettings } from '@/api/settings';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Heart, Play, Share2, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PreviewVoice } from './PreviewVoice';
import styles from './socialPreview.module.css';

type Props = { kind: keyof SocialSettings; rules: SocialSettings };
const titles = { follow: 'Nuevo seguidor', like: 'Hito de likes', share: 'Directo compartido' };
export function SocialPreview({ kind, rules }: Props) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button type='button' variant='outline'>
					<Play />
					Probar reacción
				</Button>
			</DialogTrigger>
			<DialogContent
				overlayClassName='motion-reduce:animate-none'
				className='data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-2 max-h-[90dvh] overflow-y-auto p-6 duration-300 motion-reduce:animate-none sm:max-w-md'
			>
				<DialogTitle>{titles[kind]}</DialogTitle>
				<DialogDescription>
					Esta prueba usa tus instrucciones sin guardarlas. Tu proveedor de IA o de voz puede cobrar
					por el uso.
				</DialogDescription>
				<Body kind={kind} rules={rules} />
			</DialogContent>
		</Dialog>
	);
}
const factors = [1, 2, 5, 10] as const;
const number = new Intl.NumberFormat('es-CO');
function LikeCount({ total }: { total: number }) {
	const label = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const element = label.current;
		if (!element || !window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;
		const start = performance.now();
		let frame: number;
		function tick(now: number) {
			const progress = Math.min(1, Math.max(0, now - start) / 500);
			if (element)
				element.textContent = `${number.format(Math.round(total * (1 - (1 - progress) ** 3)))} likes`;
			if (progress < 1) frame = requestAnimationFrame(tick);
		}
		tick(start);
		return () => cancelAnimationFrame(frame);
	}, [total]);
	return <span ref={label}>{number.format(total)} likes</span>;
}
function Body({ kind, rules }: Props) {
	const request = useRef<AbortController | null>(null);
	useEffect(() => () => request.current?.abort(), []);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState(false);
	const [answer, setAnswer] = useState('');
	const [viewer, setViewer] = useState(kind === 'share' ? 'María' : 'Carlos');
	const [factor, setFactor] = useState<(typeof factors)[number]>(1);
	const milestone = rules.like.milestone;
	const invalid = !Number.isInteger(milestone) || milestone < 100 || milestone > 100000;
	const blocked = pending || (kind === 'like' ? invalid : !viewer.trim());
	async function simulate() {
		if (blocked || request.current) return;
		const controller = new AbortController();
		request.current = controller;
		setPending(true);
		setAnswer('');
		setError(false);
		const prompt = rules[kind].prompt;
		try {
			const result = await previewSocial(
				kind === 'like'
					? { kind, prompt, milestone, multiplier: factor }
					: { kind, prompt, viewer: viewer.trim() },
				controller.signal,
			);
			if (!controller.signal.aborted) setAnswer(result.text);
		} catch {
			if (!controller.signal.aborted) setError(true);
		} finally {
			request.current = null;
			if (!controller.signal.aborted) setPending(false);
		}
	}
	const Icon = kind === 'follow' ? UserPlus : Share2;
	return (
		<div className='space-y-5'>
			{kind === 'like' &&
				(invalid ? (
					<p role='alert'>Elige un hito de 100 a 100.000 likes en la tarjeta.</p>
				) : (
					<>
						<fieldset disabled={pending} className='space-y-3'>
							<legend className='text-sm'>
								Hito configurado: {number.format(milestone)} likes
							</legend>
							<div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
								{factors.map((n) => (
									<Button
										type='button'
										key={n}
										className='px-1 text-xs tabular-nums'
										aria-pressed={factor === n}
										onClick={() => {
											setFactor(n);
											setAnswer('');
											setError(false);
										}}
										variant={factor === n ? 'default' : 'outline'}
									>
										{number.format(n * milestone)}
									</Button>
								))}
							</div>
						</fieldset>
						<div className='space-y-3 rounded-xl bg-muted p-4 tabular-nums'>
							<div
								key={factor}
								className='flex items-center justify-center gap-2 font-semibold text-xl'
							>
								<Heart className={`size-6 fill-current text-primary ${styles.like}`} />
								<LikeCount total={factor * milestone} />
							</div>
							<div
								key={`bar-${factor}`}
								className={`h-1.5 rounded-full bg-primary ${styles.bar}`}
							/>
							<p className='text-center text-muted-foreground text-sm'>
								Próxima meta: {number.format((factor + 1) * milestone)} likes
							</p>
						</div>
					</>
				))}
			{kind !== 'like' && (
				<>
					<label htmlFor='social-viewer' className='block space-y-2 text-sm'>
						Nombre del espectador
						<Input
							disabled={pending}
							id='social-viewer'
							value={viewer}
							maxLength={64}
							onChange={(e) => {
								setViewer(e.target.value);
								setAnswer('');
								setError(false);
							}}
						/>
					</label>
					<div className='flex items-center gap-3 rounded-xl bg-muted px-4 py-5 text-sm'>
						<Icon className={`size-6 shrink-0 text-primary ${styles[kind]}`} />
						<p className='[overflow-wrap:anywhere]'>
							{viewer.trim() || 'Alguien'}{' '}
							{kind === 'follow' ? 'ha comenzado a seguirte' : 'ha compartido tu directo'}
						</p>
					</div>
				</>
			)}
			{answer && (
				<div data-entrance='fade' className='space-y-3 rounded-xl border p-4'>
					<p aria-live='polite' className='text-sm leading-relaxed'>
						{answer}
					</p>
					<PreviewVoice text={answer} />
				</div>
			)}
			{error && (
				<p role='alert' className='text-destructive text-sm'>
					No se pudo generar la reacción. Inténtalo de nuevo.
				</p>
			)}
			<Button
				type='button'
				className='w-full'
				onClick={simulate}
				disabled={blocked}
				aria-busy={pending}
			>
				{pending && (
					<span className={styles.dots} aria-hidden='true'>
						<i />
						<i />
						<i />
					</span>
				)}
				{pending
					? 'Generando reacción…'
					: answer
						? 'Generar otra'
						: kind === 'like'
							? 'Simular hito'
							: kind === 'share'
								? 'Simular compartido'
								: 'Simular seguidor'}
			</Button>
		</div>
	);
}
