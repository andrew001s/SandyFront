'use client';
import { StepTitle } from './StepTitle';

import type { ReactNode } from 'react';

export function OnboardingStepFrame({
	title,
	description,
	children,
}: {
	title?: string;
	description?: string;
	children: ReactNode;
}) {
	return (
		<div data-motion-frame className='space-y-7'>
			<div className='space-y-3'>
				<StepTitle title={title} />
				{description && (
					<p
						data-motion-description
						className='max-w-[65ch] text-muted-foreground text-sm leading-relaxed sm:text-base'
					>
						{description}
					</p>
				)}
			</div>
			{children}
		</div>
	);
}
