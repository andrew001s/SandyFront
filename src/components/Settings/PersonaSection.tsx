import type { ReactNode } from 'react';

export function PersonaSection({
	title,
	description,
	children,
}: {
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<section className='grid @2xl:grid-cols-[30%_minmax(0,1fr)] @2xl:gap-8 gap-4 border-border border-t py-6'>
			<div>
				<h3 className='font-semibold text-sm'>{title}</h3>
				<p className='mt-1 max-w-prose text-muted-foreground text-sm leading-relaxed'>
					{description}
				</p>
			</div>
			<div className='@container min-w-0'>{children}</div>
		</section>
	);
}
