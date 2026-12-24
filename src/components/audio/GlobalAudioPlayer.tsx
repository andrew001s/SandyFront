'use client';

import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

export function GlobalAudioPlayer() {
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const mirrorAudioRef = useRef<HTMLAudioElement | null>(null);

	useEffect(() => {
		const manager = AudioQueueManager.getInstance();
		manager.setAudioElement(audioRef.current, mirrorAudioRef.current);
		let waitingForGesture = false;
		const unsubscribeError = manager.subscribePlaybackError((error) => {
			if (error instanceof Error && error.name === 'NotAllowedError') {
				waitingForGesture = true;
				toast.error('El navegador bloqueó el audio automático', {
					description: 'Haz clic en la página una vez para permitir que Sandy hable.',
				});
				return;
			}
			toast.error('No se pudo reproducir la respuesta de voz', {
				description: 'Revisa la salida de audio del navegador y vuelve a intentarlo.',
			});
		});
		const resumeAfterGesture = () => {
			if (!waitingForGesture) return;
			waitingForGesture = false;
			manager.resumePlayback();
		};
		document.addEventListener('pointerdown', resumeAfterGesture, true);
		document.addEventListener('keydown', resumeAfterGesture, true);

		return () => {
			document.removeEventListener('pointerdown', resumeAfterGesture, true);
			document.removeEventListener('keydown', resumeAfterGesture, true);
			unsubscribeError();
			manager.setAudioElement(null, null);
		};
	}, []);

	return (
		<>
			<audio ref={audioRef} preload='auto' className='hidden'>
				<track kind='captions' />
			</audio>
			<audio ref={mirrorAudioRef} preload='auto' className='hidden'>
				<track kind='captions' />
			</audio>
		</>
	);
}
