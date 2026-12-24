'use client';
import { Gift, Heart, MessagesSquare, RotateCcw } from 'lucide-react';
import { useInView, useReducedMotion } from 'motion/react';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { SiTiktok } from 'react-icons/si';
import { Reveal } from './Reveal';
import styles from './TikTokLive.module.css';
export function TikTokLive() {
	return (
		<section
			id='tiktok-live'
			aria-labelledby='tiktok-title'
			className='scroll-mt-20 border-border/60 border-y py-16 md:py-24'
		>
			<div className='mx-auto grid max-w-6xl items-center gap-12 px-4 md:grid-cols-2 md:px-6 lg:gap-20'>
				<Reveal>
					<p className='mb-4 flex items-center gap-2 font-mono text-primary text-xs uppercase tracking-wider'>
						<SiTiktok aria-hidden size={16} /> TikTok LIVE · Beta
					</p>
					<h2
						id='tiktok-title'
						className='font-bold font-display text-3xl leading-tight tracking-tight sm:text-4xl lg:text-5xl'
					>
						Tu VTuber también vive en <span className='text-primary'>TikTok.</span>
					</h2>
					<p className='mt-5 max-w-lg text-muted-foreground leading-relaxed'>
						Vincula tu canal público con tu @usuario, sin contraseña. Al iniciar los servicios,
						Sandy detecta tu directo y vuelve a conectarse si se corta la señal.
					</p>
					<ul className='mt-7 space-y-5 text-sm leading-relaxed'>
						{[
							{
								Icon: MessagesSquare,
								title: 'Un solo chat',
								text: 'Sandy responde con IA y voz mientras tú lees los mensajes de TikTok, Twitch, Kick y YouTube en el estudio.',
							},
							{
								Icon: Gift,
								title: 'Regalos y combos',
								text: 'Tu VTuber agradece cada regalo y reconoce cuando alguien envía varios seguidos.',
							},
							{
								Icon: Heart,
								title: 'Tu comunidad en directo',
								text: 'Celebra metas de likes y reacciona a nuevos seguidores, suscripciones y compartidos.',
							},
						].map(({ Icon, title, text }) => (
							<li key={title} className='flex items-start gap-4'>
								<Icon aria-hidden size={20} className='mt-0.5 shrink-0 text-primary' />
								<div>
									<strong className='font-semibold text-base'>{title}</strong>
									<p className='mt-1 text-muted-foreground'>{text}</p>
								</div>
							</li>
						))}
					</ul>
				</Reveal>
				<Reveal delay={0.15}>
					<LiveDemo />
				</Reveal>
			</div>
		</section>
	);
}

function LiveDemo() {
	const reduced = useReducedMotion();
	const ref = useRef<HTMLElement>(null);
	const inView = useInView(ref, { once: true, amount: 0.35 });
	const [run, replay] = useState(0);
	return (
		<figure
			ref={ref}
			aria-label='Simulación de TikTok LIVE'
			className='relative mx-auto w-full max-w-[20rem]'
		>
			<div className='relative isolate flex aspect-[9/16] min-h-min w-full flex-col overflow-hidden rounded-[2rem] border-4 border-[#262338] bg-[#161328] text-white shadow-xl'>
				<div
					aria-hidden
					className='-z-10 absolute inset-0 bg-[radial-gradient(ellipse_at_50%_39%,#8354a8,transparent_62%)]'
				/>
				<div className='flex items-center justify-between px-5 pt-5 font-semibold text-xs'>
					<span className='flex items-center gap-2'>
						<SiTiktok aria-hidden />
						@sandy.studio
					</span>
					<span className='rounded-md bg-rose-600 px-2 py-1'>Demo LIVE</span>
				</div>
				<div key={run} className={inView && !reduced ? styles.play : undefined}>
					<div className={styles.sandy}>
						<Image
							src='/landing/sandy-tiktok.webp'
							alt='Sandy abre un regalo de su comunidad'
							width={768}
							height={768}
							sizes='(max-width: 480px) 84vw, 330px'
							className='h-auto w-full'
						/>
					</div>
					<div className='relative px-5 pb-5 text-sm leading-relaxed'>
						<p className={styles.comment}>
							<strong className='text-cyan-200'>Nico</strong> ¡Hola, Sandy!
						</p>
						<p className={styles.gift}>
							<Gift aria-hidden size={17} />
							Luna envió 5 rosas
						</p>
						<p className={styles.reply}>
							<strong className='text-pink-200'>Sandy</strong> ¡Hola, Nico! ¡Gracias por las rosas,
							Luna!
						</p>
					</div>
					<div
						aria-hidden
						className='pointer-events-none absolute right-4 bottom-36 flex text-pink-400'
					>
						{[16, 24, 18].map((size, i) => (
							<Heart
								className={styles.heart}
								style={{ animationDelay: `${1.7 + i * 0.53}s` }}
								key={size}
								size={size}
								fill='currentColor'
							/>
						))}
					</div>
				</div>
				{!reduced && (
					<button
						type='button'
						className='mx-5 mt-auto mb-4 flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white/10 text-sm hover:bg-white/20'
						onClick={() => replay((n) => n + 1)}
					>
						<RotateCcw size={15} />
						Repetir demo
					</button>
				)}
			</div>
		</figure>
	);
}
