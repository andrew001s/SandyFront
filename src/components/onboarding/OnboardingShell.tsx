'use client';

import { StarField } from '@/components/landing/StarField';
import { Button } from '@/components/ui/button';
import { markOnboardingDismissed, rememberStudioEntry } from '@/lib/onboarding/keys';
import { useAuth } from '@clerk/nextjs';
import { useOnboarding } from '@onboardjs/react';
import { useTheme } from 'next-themes';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './motion.module.css';
import {
	type SandyOnboardingContext,
	stepOrder as originalOrder,
	routes,
	stepLabels,
} from './onboardingSteps';
import { submitOnboardingSettings } from './onboardingSubmit';
import { onboardingStepError } from './onboardingValidation';
import {
	OnboardingDraftProvider,
	useOnboardingDraft,
	usePreviewRestart,
} from './useOnboardingDraft';
import { StepMotionContext, useStepMotion } from './useStepMotion';

export function OnboardingShell() {
	return (
		<OnboardingDraftProvider>
			<OnboardingShellContent />
		</OnboardingDraftProvider>
	);
}

function OnboardingShellContent() {
	const { state, currentStep, loading, next, goToStep, renderStep } =
		useOnboarding<SandyOnboardingContext>();
	const { getToken, userId } = useAuth();
	const preview = Boolean(usePreviewRestart());
	const { resolvedTheme } = useTheme();
	const [isPersisting, setIsPersisting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const locked = useRef(false);
	const alertRef = useRef<HTMLDivElement>(null);
	const stepId = currentStep?.id;
	const { panel, transition } = useStepMotion(loading.isHydrating ? undefined : stepId);
	const path = state?.context.flowData?.path;
	const stepOrder = path ? routes[path] : originalOrder;
	const stepIndex = Math.max(0, stepOrder.indexOf(stepId as (typeof stepOrder)[number]));
	const isCompleted = stepId === 'completed';
	const isWelcome = stepId === 'welcome';
	const { channelState } = useOnboardingDraft();
	const channelBusy = stepId === 'connections' && channelState === 'busy';
	const channelDirty = stepId === 'connections' && channelState === 'dirty';
	const busy = loading.isAnyLoading || isPersisting || channelBusy;
	const [warnPending, setWarnPending] = useState(false);
	useEffect(() => {
		if (!channelDirty) setWarnPending(false);
	}, [channelDirty]);
	const message =
		warnPending && channelDirty
			? 'El canal de TikTok está pendiente. Pulsa «Vincular» para guardarlo o «Decidir después» para continuar sin aplicar el cambio.'
			: error;
	const count = stepOrder.length - 1;
	const progress = Math.round((stepIndex / count) * 100);
	const following = stepOrder[stepIndex + 1];

	useEffect(() => {
		setError(null);
		document.querySelector<HTMLElement>('[data-onboarding-title]')?.focus({ preventScroll: true });
		window.scrollTo(0, 0);
	}, [stepId]);
	useEffect(() => {
		if (message) alertRef.current?.focus();
	}, [message]);

	const save = useCallback(
		async (action: 'next' | 'later' | 'skip') => {
			if (locked.current || !state || channelBusy) return;
			if (channelDirty && action !== 'skip') {
				setWarnPending(true);
				return;
			}
			const validation =
				action === 'next'
					? onboardingStepError(String(stepId), state.context.flowData ?? {})
					: null;
			if (validation) {
				setError(validation);
				return;
			}
			locked.current = true;
			setIsPersisting(true);
			setError(null);
			try {
				if (!preview)
					await submitOnboardingSettings(state.context.flowData ?? {}, await getToken());
				if (action === 'later') {
					if (!preview) {
						markOnboardingDismissed(userId);
						rememberStudioEntry(userId, path);
					}
					await transition('exit', () => window.location.assign('/avatar'));
				} else
					await transition('forward', () => (path && following ? goToStep(following) : next()));
			} catch {
				setError(
					'No se pudo guardar. Conservamos este paso para que reintentes. Revisa tu conexión y vuelve a pulsar la acción que querías realizar.',
				);
			} finally {
				locked.current = false;
				setIsPersisting(false);
			}
		},
		[
			transition,
			preview,
			state,
			stepId,
			getToken,
			userId,
			next,
			path,
			following,
			goToStep,
			channelBusy,
			channelDirty,
		],
	);

	if (!state || loading.isHydrating)
		return (
			<div
				aria-live='polite'
				className='flex min-h-dvh items-center justify-center bg-background px-6 text-muted-foreground'
			>
				Cargando tu configuración inicial...
			</div>
		);

	return (
		<div className='relative isolate min-h-dvh overflow-x-clip bg-background text-foreground'>
			<StarField
				count={64}
				seed={12}
				className='-z-10 pointer-events-none fixed inset-0 opacity-50'
			/>
			<header className='border-border border-b bg-background/85'>
				<div className='mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6'>
					<Image
						src={resolvedTheme === 'light' ? '/icons/sandyLight.png' : '/icons/sandyDark.png'}
						alt='Sandy Studio'
						width={120}
						height={40}
						priority
						className='h-auto w-24 shrink-0 sm:w-28'
					/>
					<Button
						type='button'
						variant='ghost'
						disabled={busy}
						onClick={() => void save('later')}
						className='min-h-11 whitespace-normal text-sm'
					>
						{preview ? 'Salir de la vista previa' : 'Guardar y salir'}
					</Button>
				</div>
			</header>
			{preview && (
				<p className='bg-primary/10 px-4 py-2 text-center text-sm'>
					Vista previa · Los cambios no se guardan. Usa datos de prueba.
				</p>
			)}
			<StepMotionContext.Provider value={transition}>
				<div
					ref={panel}
					className={`${styles.flow} mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10`}
				>
					{!isWelcome && (
						<div className='mb-5 space-y-3'>
							<div className='flex items-center justify-between gap-3 text-muted-foreground text-sm'>
								<p aria-live='polite'>
									Paso {stepIndex} de {count}
								</p>
								<p>
									{path && (path === 'avatar' ? 'Solo avatar · ' : 'Avatar con IA · ')}
									{stepLabels[stepId as keyof typeof stepLabels] ?? 'Configuración inicial'}
								</p>
							</div>
							<div className='relative h-1 overflow-hidden rounded-full bg-muted'>
								<progress
									aria-label='Recorrido de configuración'
									max={100}
									value={progress}
									aria-valuetext={`Paso ${stepIndex} de ${count}`}
									className='sr-only'
								/>
								<div
									aria-hidden='true'
									className={styles.progress}
									style={{ transform: `scaleX(${progress / 100})` }}
								/>
							</div>
						</div>
					)}
					<section
						aria-label='Configuración inicial'
						className={isWelcome ? '' : 'rounded-xl border border-border bg-card'}
					>
						<fieldset
							disabled={isPersisting}
							aria-busy={isPersisting}
							className={isWelcome ? 'min-w-0' : 'min-w-0 p-5 sm:p-8'}
						>
							{renderStep()}
							{isWelcome && (
								<div data-motion-hint className='mt-4 text-center'>
									<Button variant='link' type='button' onClick={() => void save('later')}>
										Explorar el estudio sin configurar
									</Button>
								</div>
							)}
						</fieldset>
						{message && (
							<div
								ref={alertRef}
								role='alert'
								tabIndex={-1}
								className='mx-5 mb-5 rounded-lg border border-destructive/50 p-4 text-foreground text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-ring sm:mx-8'
							>
								{message}
							</div>
						)}
						{!isWelcome && !isCompleted && (
							<footer className='rounded-b-xl border-border border-t bg-card px-4 py-3 sm:px-6'>
								<div className='flex flex-wrap items-center justify-between gap-2'>
									<Button
										type='button'
										variant='ghost'
										disabled={!stepIndex || busy}
										className='min-h-11'
										onClick={() => {
											setError(null);
											void transition('back', () => goToStep(stepOrder[stepIndex - 1]));
										}}
									>
										Atrás
									</Button>
									<div className='flex flex-wrap items-center gap-2'>
										<Button
											type='button'
											variant='ghost'
											disabled={busy}
											className='min-h-11 px-2 text-muted-foreground'
											onClick={() => void save('skip')}
										>
											Decidir después
										</Button>
										<Button
											type='button'
											disabled={busy}
											className='min-h-11'
											onClick={() => void save('next')}
										>
											{preview ? 'Continuar' : isPersisting ? 'Guardando...' : 'Guardar y seguir'}
										</Button>
									</div>
								</div>
								<p className='mt-2 text-muted-foreground text-xs leading-relaxed'>
									{preview
										? 'Puedes avanzar sin claves con «Decidir después».'
										: 'Tus cambios se guardan al seguir o salir. Las conexiones se actualizan al vincular tu cuenta.'}
								</p>
							</footer>
						)}
					</section>
				</div>
			</StepMotionContext.Provider>
		</div>
	);
}
