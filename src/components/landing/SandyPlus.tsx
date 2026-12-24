'use client';

import { AuthAction } from '@/components/landing/AuthAction';
import { Reveal } from '@/components/landing/Reveal';
import { MemoryPlans } from '@/components/support/MemoryPlans';
import { ArrowRight, Check } from 'lucide-react';
import Image from 'next/image';

export function SandyPlus() {
	return (
		<section
			id='sandy-plus'
			aria-labelledby='plus-title'
			className='scroll-mt-20 border-border/60 border-y bg-primary/[0.035] py-16 md:py-24'
		>
			<div className='mx-auto grid max-w-6xl items-center gap-10 px-4 md:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16'>
				<Reveal>
					<h2
						id='plus-title'
						className='font-bold font-display text-3xl leading-tight tracking-tight sm:text-4xl'
					>
						¿Qué obtienes con <span className='whitespace-nowrap text-primary'>Sandy Plus</span>?
					</h2>
					<ul className='my-8 space-y-5'>
						{[
							[
								'Más memoria para tu comunidad',
								'Todos tus personajes comparten más recuerdos de cada espectador, incluso entre directos.',
							],
							[
								'Recuerdos sin pedirlos',
								'Con la memoria activa, Sandy reconoce gustos y compromisos en la conversación, sin que tengas que decir «recuerda esto».',
							],
							[
								'Tu directo sin marca de agua',
								'Quita el aviso de apoyo de tus avatares PNG, 2D y 3D y de tus overlays de OBS.',
							],
						].map(([title, description]) => (
							<li key={title} className='flex gap-3'>
								<Check aria-hidden className='mt-1 size-5 shrink-0 text-primary' />
								<div>
									<h3 className='font-semibold'>{title}</h3>
									<p className='mt-1 text-muted-foreground text-sm leading-relaxed'>
										{description}
									</p>
								</div>
							</li>
						))}
					</ul>
					<p className='mb-4 flex flex-wrap items-baseline gap-3'>
						<strong className='font-display text-3xl'>US$3</strong>
						<span className='text-muted-foreground text-sm'>Pago único para toda tu cuenta</span>
					</p>
					<AuthAction action='app' className='h-11 px-5'>
						Ver disponibilidad en Sandy <ArrowRight aria-hidden />
					</AuthAction>
				</Reveal>
				<Reveal
					delay={0.15}
					className='min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm'
				>
					<Image
						src='/landing/sandy-memories.webp'
						width={1254}
						height={474}
						sizes='(min-width: 1024px) 600px, 100vw'
						alt=''
						className='h-auto w-full'
					/>
					<div className='p-4 sm:p-7'>
						<MemoryPlans />
					</div>
				</Reveal>
			</div>
		</section>
	);
}
