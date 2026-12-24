import { backendClient } from '@/api/backendClient';
import type { TikTokSupervision } from '@/api/sandycore';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
type Props = { state: TikTokSupervision; refresh: () => Promise<unknown> };
export function TikTokStatus({ state, refresh }: Props) {
	const [error, setError] = useState('');
	const [seconds, setSeconds] = useState(state.retry_after);
	useEffect(() => {
		setSeconds(state.retry_after);
		if (state.phase === 'live') {
			setError('');
			let active = true;
			let timer: number;
			async function check() {
				try {
					const { data } = await backendClient.get<TikTokSupervision | null>('/tiktok/supervision');
					if (active && data?.phase !== 'live') await refresh();
				} catch {
					// El sondeo general sigue activo si falla la consulta rápida.
				}
				if (active) timer = window.setTimeout(check, 2000);
			}
			timer = window.setTimeout(check, 2000);
			return () => {
				active = false;
				window.clearTimeout(timer);
			};
		}
		if (state.phase === 'connecting') {
			const timer = window.setTimeout(() => void refresh(), 3000);
			return () => window.clearTimeout(timer);
		}
		if (state.retry_after == null) return;
		const deadline = Date.now() + state.retry_after * 1000;
		const timer = window.setInterval(() => {
			const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
			setSeconds(left);
			if (!left) {
				window.clearInterval(timer);
				void refresh();
			}
		}, 1000);
		return () => window.clearInterval(timer);
	}, [state, refresh]);
	const [busy, setBusy] = useState(false);
	async function retry() {
		setBusy(true);
		setError('');
		try {
			const { data } = await backendClient.post<{ accepted: boolean }>('/tiktok/retry');
			if (!data.accepted) setError('No hay un reintento pendiente.');
			await refresh();
		} catch {
			setError('No se pudo reintentar la conexión.');
		} finally {
			setBusy(false);
		}
	}
	const labels: Record<TikTokSupervision['phase'], string> = {
		ended: 'Directo finalizado',
		failed:
			'No se pudo acceder al canal. Puede que el canal no exista, nunca haya transmitido o no tenga acceso a LIVE.',
		retrying: 'Reconectando',
		recovering: 'Recuperando conexión',
		live: 'En directo',
		waiting: 'Esperando directo',
		connecting: 'Conectando…',
	};
	return (
		<>
			<output className='mt-2 flex items-center gap-2 font-medium text-xs'>
				{state.phase === 'live' && (
					<span
						aria-hidden='true'
						className='size-2 rounded-full bg-emerald-500 motion-safe:animate-pulse'
					/>
				)}
				TikTok LIVE · {labels[state.phase]}
			</output>
			{(state.phase === 'retrying' || state.phase === 'recovering') && seconds != null && (
				<span className='tabular-nums'>
					Intento {state.attempt} en {seconds} s
				</span>
			)}
			{['retrying', 'recovering', 'failed', 'waiting', 'ended'].includes(state.phase) && (
				<Button type='button' size='sm' variant='ghost' disabled={busy} onClick={retry}>
					Reintentar ahora
				</Button>
			)}
			{error && <span role='alert'>{error}</span>}
		</>
	);
}
