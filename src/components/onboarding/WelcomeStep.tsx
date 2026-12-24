'use client';
import { useOnboarding } from '@onboardjs/react';
import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { StepTitle } from './StepTitle';
import type { SandyOnboardingContext } from './onboarding.types';
import { useOnboardingDraft } from './useOnboardingDraft';
import { useStepTransition } from './useStepMotion';

const paths = [
	[
		'avatar',
		'Solo avatar',
		'Controla tu avatar con la cámara, el micrófono o atajos.',
		'Preparar mi avatar',
	],
	[
		'ai',
		'Avatar con IA',
		'Dale personalidad y voz para conversar con tu chat.',
		'Configurar con IA',
	],
] as const;

export function WelcomeStep() {
	const transition = useStepTransition();
	const { goToStep } = useOnboarding<SandyOnboardingContext>();
	const { update } = useOnboardingDraft();
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	async function choose(path: 'avatar' | 'ai') {
		setBusy(true);
		try {
			await update({ path });
			await transition('forward', () => goToStep('vtube-studio'));
		} catch {
			setBusy(false);
			setFailed(true);
		}
	}
	return (
		<div className='text-center'>
			<StepTitle title='¡Hola! Bienvenido a Sandy Studio.' welcome />
			<p data-motion-description className='mt-3 text-lg text-muted-foreground sm:text-2xl'>
				¿Cómo quieres empezar?
			</p>
			<div className='mt-7 grid gap-5 sm:grid-cols-2'>
				{paths.map(([path, title, copy, action]) => (
					<button
						data-motion-card
						key={path}
						type='button'
						disabled={busy}
						onClick={() => void choose(path)}
						className='grid grid-cols-[30%_1fr] items-center gap-3 overflow-hidden rounded-2xl border border-border bg-card pb-4 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-ring sm:flex sm:flex-col sm:pt-4 sm:pb-6 sm:text-center'
					>
						<Image
							data-motion-art
							width={768}
							height={512}
							priority
							src={`/onboarding/${path}.png`}
							alt=''
							className='h-32 w-full object-cover sm:h-[clamp(11rem,30vh,19rem)] sm:object-contain sm:object-bottom'
						/>
						<span data-motion-copy className='space-y-2 pr-3 sm:px-5'>
							<strong className='block font-display text-xl sm:text-2xl'>{title}</strong>
							<span className='block text-muted-foreground text-sm sm:text-base'>{copy}</span>
						</span>
						<span
							className={`col-span-2 mx-4 mt-auto flex min-h-12 items-center justify-center gap-2 rounded-xl border border-primary font-semibold sm:mx-6 sm:self-stretch ${path === 'ai' ? 'bg-primary text-primary-foreground' : 'text-primary'}`}
						>
							{action}
							<ArrowRight aria-hidden className='size-4' />
						</span>
					</button>
				))}
			</div>
			{failed && <p role='alert'>No se pudo abrir la configuración. Vuelve a elegir una opción.</p>}
		</div>
	);
}
