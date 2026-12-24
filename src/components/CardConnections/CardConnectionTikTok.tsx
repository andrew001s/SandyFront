'use client';

import { backendClient } from '@/api/backendClient';
import { TikTokStatus } from '@/components/ServiceControl/TikTokStatus';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useServiceStatus } from '@/hooks/useServiceStatus';
import { useEffect, useLayoutEffect, useState } from 'react';

const invalidUsername =
	'Usuario de TikTok inválido. Usa hasta 24 letras, números, puntos o guiones bajos, sin punto final.';

export type ChannelState = 'busy' | 'dirty' | 'ready';

export function CardConnectionTikTok({
	onboarding = false,
	onLinkedChange,
	onStateChange,
}: {
	onboarding?: boolean;
	onLinkedChange?: (linked: boolean | undefined) => void;
	onStateChange?: (state: ChannelState) => void;
} = {}) {
	const [expanded, setExpanded] = useState(false);
	const { serviceStatus, refresh } = useServiceStatus();
	const [name, setName] = useState<string | null>(null);
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState('');
	const [busy, setBusy] = useState(false);

	const [error, setError] = useState('');
	const [loading, setLoading] = useState(true);
	const [readFailed, setReadFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		let active = true;
		backendClient
			.get('/tiktok')
			.then(({ data }) => {
				if (!active) return;
				if (
					data?.username !== null &&
					(typeof data?.username !== 'string' || !data.username.trim())
				) {
					setReadFailed(true);
					return;
				}
				setName(data.username);
			})
			.catch(() => {
				if (active) setReadFailed(true);
			})
			.finally(() => {
				if (active) setLoading(false);
			});
		return () => {
			active = false;
		};
	}, [attempt]);

	const dirty = Boolean(
		(editing || !name) && draft.trim() && draft.trim().replace(/^@/, '') !== name,
	);
	useLayoutEffect(() => {
		onStateChange?.(busy || loading ? 'busy' : dirty ? 'dirty' : 'ready');
	}, [busy, loading, dirty, onStateChange]);
	useEffect(() => {
		if (!loading && !busy) onLinkedChange?.(readFailed ? undefined : Boolean(name));
	}, [loading, busy, readFailed, name, onLinkedChange]);

	if (loading) return <output>Consultando canal…</output>;

	if (readFailed)
		return (
			<div className='flex flex-wrap items-center gap-3 text-sm'>
				<p role='alert' className='text-destructive'>
					No se pudo consultar el canal de TikTok. Comprueba la conexión antes de hacer cambios.
				</p>
				<Button
					type='button'
					variant='outline'
					onClick={() => {
						setLoading(true);
						setReadFailed(false);
						setAttempt((value) => value + 1);
					}}
				>
					Reintentar consulta
				</Button>
			</div>
		);

	async function save(remove = false) {
		setError('');
		const username = draft.trim();
		if (!remove && (!/^@?[a-zA-Z0-9_.]{1,24}$/.test(username) || username.endsWith('.'))) {
			setError(invalidUsername);
			return;
		}
		setBusy(true);
		try {
			if (remove) {
				await backendClient.delete('/tiktok');
				setName(null);
				setExpanded(false);
				void refresh();
				setDraft('');
				return;
			}
			const result = await backendClient.put('/tiktok', { username });
			setName(result.data.username);
			void refresh();
			setEditing(false);
		} catch (err) {
			const status = (err as { response?: { status: number } })?.response?.status;
			setError(
				status === 422 ? invalidUsername : 'No se pudo actualizar el canal. Inténtalo de nuevo.',
			);
		} finally {
			setBusy(false);
		}
	}

	const alert = error && (
		<p role='alert' className='w-full text-destructive text-sm'>
			{error}
		</p>
	);
	if (name && !editing)
		return (
			<div className='flex flex-wrap items-center gap-3 text-sm'>
				<span className='text-muted-foreground'>Vinculado</span>
				<p className='mr-auto break-all font-medium'>@{name}</p>
				<Button
					variant='outline'
					disabled={busy}
					onClick={() => {
						setError('');
						setDraft(name);
						setEditing(true);
					}}
				>
					Cambiar
				</Button>
				<Button variant='ghost' disabled={busy} onClick={() => void save(true)}>
					Desvincular
				</Button>
				{onboarding && !serviceStatus?.tiktok_supervision && (
					<p className='w-full text-muted-foreground'>
						Cuando inicies los servicios, Sandy buscará tu directo automáticamente.
					</p>
				)}
				{serviceStatus?.tiktok_supervision && (
					<div className='w-full'>
						<TikTokStatus state={serviceStatus.tiktok_supervision} refresh={refresh} />
					</div>
				)}
				{alert}
			</div>
		);

	if (onboarding && !expanded && !editing)
		return (
			<div className='flex flex-wrap items-center justify-between gap-3 text-sm'>
				<p className='max-w-xs text-muted-foreground'>
					Usa el nombre de tu canal público, sin contraseña. Esto no verifica la propiedad del
					canal.
				</p>
				<Button
					type='button'
					variant='outline'
					className='min-h-11'
					onClick={() => setExpanded(true)}
				>
					Vincular canal
				</Button>
				{alert}
			</div>
		);
	return (
		<form
			className='motion-safe:fade-in motion-safe:slide-in-from-top-1 space-y-3 text-sm motion-safe:animate-in motion-safe:duration-500'
			onSubmit={(e) => {
				e.preventDefault();
				void save();
			}}
		>
			<p>
				{editing
					? 'Al cambiar de canal se detendrá la conexión anterior.'
					: onboarding
						? 'Escribe el nombre de tu canal público. No necesitas estar en directo.'
						: 'Sin vincular'}
			</p>
			<label htmlFor='tiktok-channel' className='block'>
				Usuario de TikTok
				<Input
					id='tiktok-channel'
					placeholder='@usuario'
					className='mt-1'
					value={draft}
					onChange={(e) => setDraft(e.target.value)}
					disabled={busy}
					required
				/>
			</label>
			<Button disabled={busy || !draft.trim()}>Vincular</Button>
			{(editing || onboarding) && (
				<Button
					type='button'
					variant='ghost'
					disabled={busy}
					onClick={() => {
						setError('');
						setDraft('');
						setEditing(false);
						setExpanded(false);
					}}
				>
					Cancelar
				</Button>
			)}
			{alert}
		</form>
	);
}
