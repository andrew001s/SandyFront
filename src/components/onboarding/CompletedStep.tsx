'use client';

import { Button } from '@/components/ui/button';
import { markOnboardingComplete, rememberStudioEntry } from '@/lib/onboarding/keys';
import { useAuth } from '@clerk/nextjs';
import { useOnboarding } from '@onboardjs/react';
import { useStepTransition } from './useStepMotion';

import posthog from 'posthog-js';
import { useRef, useState } from 'react';

import { OnboardingStepFrame } from './OnboardingStepFrame';
import type { SandyOnboardingContext } from './onboarding.types';
import { onboardingReadiness } from './onboardingReadiness';
import { submitOnboardingSettings } from './onboardingSubmit';
import { usePreviewRestart } from './useOnboardingDraft';

export function CompletedStep() {
	const transition = useStepTransition();
	const { state, goToStep } = useOnboarding<SandyOnboardingContext>();
	const { getToken, userId } = useAuth();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const locked = useRef(false);
	const restart = usePreviewRestart();
	const finish = async () => {
		if (restart) {
			await transition('back', restart);
			return;
		}
		if (locked.current) return;
		locked.current = true;
		setSaving(true);
		setError(null);
		try {
			await submitOnboardingSettings(state?.context.flowData ?? {}, await getToken(), true);
			markOnboardingComplete(userId);
			rememberStudioEntry(userId, state?.context.flowData?.path);
			posthog.capture('onboarding_completed');
			await transition('exit', () => window.location.replace('/avatar'));
		} catch {
			setError(
				'No se pudo guardar la configuración final. Sigues aquí para poder reintentar; todavía no marcamos el recorrido como completado.',
			);
		} finally {
			locked.current = false;
			setSaving(false);
		}
	};
	return (
		<div className='space-y-7'>
			<OnboardingStepFrame
				title='Revisa tu configuración'
				description='Puedes ajustar estos datos ahora o más tarde en el estudio.'
			>
				<h2 className='font-semibold text-base'>Tu configuración, de un vistazo</h2>
				<dl className='divide-y divide-border'>
					{onboardingReadiness(state?.context.flowData ?? {}).map((row) => (
						<div
							data-motion-row
							key={row.step}
							className='flex items-start justify-between gap-3 py-3'
						>
							<div className='min-w-0'>
								<dt className='font-semibold text-sm'>{row.label}</dt>
								<dd className='mt-1 text-muted-foreground text-sm leading-relaxed'>
									{row.step === 'connections'
										? row.status.split('\n').map((line) => (
												<span className='block' key={line}>
													{line}
												</span>
											))
										: row.status}
								</dd>
							</div>
							<Button
								type='button'
								variant='ghost'
								disabled={saving}
								className='min-h-11 shrink-0'
								aria-label={`Revisar ${row.label}`}
								onClick={() => void transition('back', () => goToStep(row.step))}
							>
								Revisar
							</Button>
						</div>
					))}
				</dl>
				<div className='border-border border-t pt-5 text-sm leading-relaxed'>
					<h2 className='font-semibold'>Tu siguiente paso</h2>
					<p className='mt-2 text-muted-foreground'>
						Abre la pestaña de tu avatar, carga el modelo y configura las expresiones que quieras
						usar.{' '}
						{state?.context.flowData?.path !== 'avatar' &&
							'Cuando tengas IA y voz preparadas, inicia Servicio de emisión y prueba el micrófono del dock.'}
					</p>
					<p className='mt-2 text-muted-foreground'>
						Después puedes copiar Overlay OBS para añadir el avatar a tu escena. No iniciamos
						servicios al terminar esta guía.
					</p>
				</div>
				{error && (
					<p
						role='alert'
						className='rounded-lg border border-destructive/50 p-3 text-sm leading-relaxed'
					>
						{error}
					</p>
				)}
				<Button
					type='button'
					disabled={saving}
					className='min-h-11 w-full sm:w-auto'
					onClick={() => void finish()}
				>
					{restart
						? 'Volver a empezar'
						: saving
							? 'Guardando configuración...'
							: 'Guardar y entrar al estudio'}
				</Button>
			</OnboardingStepFrame>
		</div>
	);
}
