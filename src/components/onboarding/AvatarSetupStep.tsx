'use client';

import { Check } from 'lucide-react';
import Image from 'next/image';
import { OnboardingStepFrame } from './OnboardingStepFrame';
import type { OnboardingFlowData, StepProps } from './onboarding.types';
import { useOnboardingDraft } from './useOnboardingDraft';

const formats = [
	{
		id: 'pngtuber',
		label: 'PNGTuber',
		description: 'Imágenes PNG para reposo y habla.',
		image: '/onboarding/formats/sandy-pngtuber.png',
	},
	{
		id: 'live2d',
		label: 'Live2D',
		description: 'Paquete ZIP con el modelo 2D.',
		image: '/onboarding/formats/sandy-live2d.png',
	},
	{
		id: 'livliv',
		label: 'LivLiv',
		description: 'Archivo .livliv en la pestaña 2D.',
		image: '/avatars/sandy/sandy_happy.png',
	},
	{
		id: 'vrm',
		label: 'VRM',
		description: 'Modelo 3D en formato .vrm.',
		image: '/onboarding/formats/sandy-vrm.png',
	},
] as const;

export function AvatarSetupStep({ payload }: StepProps) {
	const { data, update } = useOnboardingDraft();
	return (
		<OnboardingStepFrame title={payload.title} description={payload.description}>
			<fieldset
				aria-label='Formato del avatar'
				className='grid gap-3 sm:grid-cols-2 lg:grid-cols-4'
			>
				{formats.map((format) => (
					<button
						data-motion-card
						key={format.id}
						type='button'
						aria-label={format.label}
						aria-pressed={data.avatarMode === format.id}
						className={`flex min-w-0 items-center gap-3 overflow-hidden rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 sm:flex-col sm:items-stretch sm:text-center ${data.avatarMode === format.id ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-muted/50'}`}
						onClick={() =>
							void update({
								avatarMode: format.id as OnboardingFlowData['avatarMode'],
								control:
									format.id === 'pngtuber' && data.control === 'camera' ? undefined : data.control,
							})
						}
					>
						<span className='relative block aspect-square w-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:aspect-[4/5] sm:w-full'>
							<Image
								data-motion-art
								src={format.image}
								alt=''
								fill
								sizes='(min-width: 640px) 210px, 96px'
								className='object-contain'
							/>
						</span>
						<span data-motion-copy className='min-w-0 flex-1'>
							<span className='flex items-start justify-between gap-2 font-semibold text-base sm:justify-center'>
								{format.label}
								{data.avatarMode === format.id && (
									<Check aria-hidden='true' className='size-4 shrink-0 text-primary' />
								)}
							</span>
							<span className='mt-2 block text-muted-foreground text-sm leading-relaxed'>
								{format.description}
							</span>
						</span>
					</button>
				))}
			</fieldset>
			<p className='text-muted-foreground text-sm'>
				Live2D y LivLiv comparten la pestaña 2D. El modelo se carga en el estudio, sin iniciar la
				emisión.
			</p>
		</OnboardingStepFrame>
	);
}
