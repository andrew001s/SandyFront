'use client';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ArrowRight, Box, X } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

export const SANDY_NEWS_STORAGE_KEY = 'sandy_news_last_seen_version';
export const CURRENT_NEWS_VERSION = '0.2.8';
export const OPEN_NEWS_MODAL_EVENT = 'open-sandy-news-modal';

export const openNewsModal = () => {
	if (typeof window !== 'undefined') {
		window.dispatchEvent(new CustomEvent(OPEN_NEWS_MODAL_EVENT));
	}
};

export function NewsModal({
	skipAutomatic = false,
	blocked = false,
	onReadyChange,
}: { skipAutomatic?: boolean; blocked?: boolean; onReadyChange?: (ready: boolean) => void }) {
	const router = useRouter();
	const [isOpen, setIsOpen] = useState(false);
	const [skipOnMount] = useState(skipAutomatic);

	const handleClose = useCallback(() => {
		setIsOpen(false);
		if (typeof window !== 'undefined') {
			try {
				window.localStorage.setItem(SANDY_NEWS_STORAGE_KEY, CURRENT_NEWS_VERSION);
			} catch (e) {
				console.error('No se pudo guardar la versión de novedades en localStorage:', e);
			}
		}
	}, []);

	const handleGoToAvatar = useCallback(() => {
		handleClose();
		router.push('/avatar');
	}, [handleClose, router]);

	useEffect(() => {
		if (skipOnMount) {
			onReadyChange?.(true);
			return;
		}
		try {
			if (window.localStorage.getItem(SANDY_NEWS_STORAGE_KEY) !== CURRENT_NEWS_VERSION) {
				setIsOpen(true);
				return;
			}
		} catch {
			/* El recorrido sigue disponible aunque no haya almacenamiento. */
		}
		onReadyChange?.(true);
	}, [skipOnMount, onReadyChange]);

	useEffect(() => {
		if (blocked) return;
		const open = () => {
			onReadyChange?.(false);
			setIsOpen(true);
		};
		window.addEventListener(OPEN_NEWS_MODAL_EVENT, open);
		return () => window.removeEventListener(OPEN_NEWS_MODAL_EVENT, open);
	}, [blocked, onReadyChange]);

	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => {
				if (!open) handleClose();
				else setIsOpen(true);
			}}
		>
			<DialogContent
				onCloseAutoFocus={() => onReadyChange?.(true)}
				className='max-h-[92dvh] w-[92vw] max-w-[430px] gap-0 overflow-y-auto border-0 bg-transparent p-0 shadow-2xl sm:max-w-[460px] [&>button]:hidden'
			>
				<div className='relative flex flex-col overflow-hidden rounded-[32px] border border-indigo-400/20 bg-[#161233]'>
					<button
						type='button'
						onClick={handleClose}
						aria-label='Cerrar modal'
						className='absolute top-3 right-3 z-20 flex size-11 items-center justify-center rounded-full bg-[#0E1022] text-white transition-colors hover:bg-[#262A4D] focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2'
					>
						<X aria-hidden className='size-4' />
					</button>
					<div className='relative h-44 w-full overflow-hidden sm:h-56'>
						<Image
							src='/news/livliv-studio-banner.webp'
							alt='Avatar 2D animado en un estudio de streaming con controles para moverlo y ajustar el zoom'
							fill
							priority
							sizes='(max-width: 640px) 92vw, 460px'
							className='pointer-events-none select-none object-cover object-center'
						/>
						<span className='absolute top-4 left-4 rounded-full border border-white/20 bg-[#0E1022] px-3 py-1.5 font-mono text-white text-xs'>
							v{CURRENT_NEWS_VERSION}
						</span>
					</div>
					<div className='-mt-5 relative mx-3 mb-3 rounded-[26px] bg-[#fbfbff] p-5 text-slate-800 sm:p-6'>
						<div className='space-y-2 border-slate-200 border-b pb-4'>
							<DialogTitle className='font-bold font-display text-slate-900 text-xl leading-tight sm:text-2xl'>
								Más opciones para tu avatar 2D
							</DialogTitle>
							<DialogDescription className='text-slate-600 text-sm'>
								Carga modelos LivLiv y ajusta su posición desde el estudio.
							</DialogDescription>
						</div>
						<ul className='my-4 space-y-4 text-slate-700 text-sm leading-relaxed'>
							<li>
								<p className='font-semibold text-slate-900'>Ahora también puedes usar LivLiv</p>
								<p>
									Carga un archivo{' '}
									<code className='rounded bg-slate-100 px-1 font-mono text-xs'>.livliv</code> para
									usar el reproductor LivLiv. Los archivos{' '}
									<code className='rounded bg-slate-100 px-1 font-mono text-xs'>.zip</code> siguen
									cargándose con Live2D.
								</p>
							</li>
							<li>
								<p className='font-semibold text-slate-900'>Mueve y acerca tu modelo</p>
								<p>
									Arrástralo para cambiar su posición y usa la rueda del ratón para ajustar el zoom.
								</p>
							</li>
							<li>
								<p className='font-semibold text-slate-900'>Sincronizado con OBS</p>
								<p>El modelo, la posición y la escala se reflejan en el overlay 2D.</p>
							</li>
						</ul>
						<div className='flex flex-wrap gap-2'>
							<Button
								type='button'
								onClick={handleGoToAvatar}
								className='min-h-11 flex-1 gap-2 rounded-xl bg-violet-600 text-white hover:bg-violet-700 focus-visible:ring-violet-600 focus-visible:ring-offset-2 focus-visible:ring-offset-white'
							>
								<Box aria-hidden className='size-4' />
								<span>Abrir estudio</span>
								<ArrowRight aria-hidden className='size-4' />
							</Button>
						</div>
						<button
							type='button'
							onClick={handleClose}
							className='mt-3 min-h-11 w-full rounded-lg font-medium text-slate-600 text-sm hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-violet-600 focus-visible:outline-offset-2'
						>
							Entendido
						</button>
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
