'use client';
import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useRef, useState } from 'react';
import { OnboardingStepFrame } from './OnboardingStepFrame';
import { useOnboardingDraft } from './useOnboardingDraft';

export function ControlStep() {
	const { data, update } = useOnboardingDraft();
	const stream = useRef<MediaStream | null>(null);
	const video = useRef<HTMLVideoElement>(null);
	const request = useRef(0);
	const [status, setStatus] = useState<'idle' | 'waiting' | 'active' | 'error'>('idle');
	const release = useCallback(() => {
		request.current++;
		for (const track of stream.current?.getTracks() ?? []) track.stop();
		stream.current = null;
	}, []);
	useEffect(() => release, [release]);
	async function test(camera: boolean) {
		release();
		const id = request.current;
		setStatus('waiting');
		try {
			const media = await navigator.mediaDevices.getUserMedia({ video: camera, audio: !camera });
			if (id !== request.current) {
				for (const track of media.getTracks()) track.stop();
				return;
			}
			stream.current = media;
			if (camera && video.current) video.current.srcObject = media;
			setStatus('active');
		} catch {
			if (id === request.current) setStatus('error');
		}
	}
	const camera = data.control === 'camera';
	return (
		<OnboardingStepFrame
			title='¿Cómo quieres controlar tu avatar?'
			description='Elige qué probar primero. Los controles se activan en el estudio.'
		>
			<div className='grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]'>
				{(
					[
						['camera', 'Cámara', 'Comprueba el encuadre de tu rostro.'],
						['mic', 'Micrófono', 'Comprueba el acceso al micrófono para animar la boca.'],
						['keys', 'Atajos', 'Cambia de expresión con el teclado.'],
					] as const
				)
					.filter(([key]) => key !== 'camera' || data.avatarMode !== 'pngtuber')
					.map(([key, label, copy]) => (
						<button
							type='button'
							data-motion-row
							key={key}
							aria-pressed={data.control === key}
							onClick={() => {
								release();
								setStatus('idle');
								void update({ control: key });
							}}
							className='rounded-xl border p-5 text-left hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10'
						>
							<strong>{label}</strong>
							<span className='mt-2 block text-muted-foreground text-sm'>{copy}</span>
						</button>
					))}
			</div>
			<video
				ref={video}
				muted
				autoPlay
				playsInline
				hidden={!camera || status !== 'active'}
				className='mx-auto max-h-60 rounded-xl'
			/>
			{data.control === 'keys' ? (
				<p>En el estudio, abre Avatar → Expresiones y asigna una tecla a cada expresión.</p>
			) : (
				data.control && (
					<div className='space-y-3'>
						<Button
							type='button'
							disabled={status === 'waiting'}
							onClick={() => {
								if (status === 'active') {
									release();
									setStatus('idle');
								} else void test(camera);
							}}
						>
							{status === 'active'
								? 'Finalizar prueba'
								: camera
									? 'Probar cámara'
									: 'Probar micrófono'}
						</Button>
						<output className='block'>
							{status === 'error'
								? 'No se pudo acceder al dispositivo. Revisa los permisos del navegador.'
								: status === 'active'
									? 'Dispositivo conectado. La prueba termina al salir de este paso.'
									: 'La prueba es local. No se graba ni se envía audio o video.'}
						</output>
					</div>
				)
			)}
		</OnboardingStepFrame>
	);
}
