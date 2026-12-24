import { Fragment } from 'react';
export function StepTitle({ title, welcome = false }: { title?: string; welcome?: boolean }) {
	return (
		<h1
			data-onboarding-title
			tabIndex={-1}
			aria-label={title}
			className={`font-bold font-display tracking-tight outline-none ${welcome ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl'}`}
		>
			{title?.split(' ').map((word, i) => (
				<Fragment key={`${i}-${word}`}>
					{i > 0 && ' '}
					<span className='inline-block overflow-clip align-bottom leading-[1.25]'>
						<span data-motion-word className='inline-block'>
							{word}
						</span>
					</span>
				</Fragment>
			))}
		</h1>
	);
}
