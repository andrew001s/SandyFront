import { backendClient } from '@/api/backendClient';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
const path = '/ai/memory/permanent/entries';
export const categories = {
	creator: 'Creador',
	viewer: 'Espectadores',
	event: 'Eventos del canal',
	pending: 'Temas pendientes',
} as const;
type Entry = {
	id: string;
	text: string;
	category: keyof typeof categories;
	viewer?: string;
	active: boolean;
};
type Props = { limit: number; onCount: (count: number) => void };
export function MemoryManager({ limit, onCount }: Props) {
	return (
		<Dialog>
			<DialogTrigger asChild>
				<Button type='button' variant='outline' size='sm'>
					Gestionar recuerdos
				</Button>
			</DialogTrigger>
			<DialogContent className='max-h-[92dvh] w-[min(94vw,40rem)] gap-3 overflow-y-auto pb-5'>
				<DialogHeader>
					<DialogTitle>Mis recuerdos</DialogTitle>
					<DialogDescription>Los cambios se aplican a todos tus personajes.</DialogDescription>
				</DialogHeader>
				<MemoryList limit={limit} onCount={onCount} />
			</DialogContent>
		</Dialog>
	);
}

function MemoryList({ limit, onCount }: Props) {
	const [rows, setRows] = useState<Entry[]>([]);
	const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
	const [attempt, retry] = useState(0);
	useEffect(() => {
		const ctrl = new AbortController();
		backendClient
			.get<Entry[]>(path, { signal: ctrl.signal })
			.then(({ data }) => {
				if (!ctrl.signal.aborted) {
					setRows(data);
					setStatus('ready');
				}
			})
			.catch(() => {
				if (!ctrl.signal.aborted) setStatus('failed');
			});
		return () => ctrl.abort();
	}, [attempt]);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	async function update(id: string, change: Partial<Pick<Entry, 'text' | 'active'>>) {
		setBusy(true);
		setError('');
		try {
			await backendClient.patch(`${path}/${id}`, change);
			setRows((list) => list.map((r) => (r.id === id ? { ...r, ...change } : r)));
			setEditing('');
		} catch {
			setError('No se pudo guardar. Revisa el texto y evita datos sensibles.');
		} finally {
			setBusy(false);
		}
	}
	async function remove(id: string) {
		setBusy(true);
		setError('');
		try {
			const { data } = await backendClient.delete<{ count: number }>(`${path}/${id}`);
			setRows((list) => list.filter((row) => row.id !== id));
			onCount(data.count);
			setDeleting('');
		} catch {
			setError('No se pudo eliminar el recuerdo.');
		} finally {
			setBusy(false);
		}
	}
	const [deleting, setDeleting] = useState('');
	const [editing, setEditing] = useState('');
	const [text, setText] = useState('');
	const [query, setQuery] = useState('');
	const [category, setCategory] = useState('');
	const filtered = rows.filter(
		(row) =>
			(!category || row.category === category) &&
			row.text.toLowerCase().includes(query.trim().toLowerCase()),
	);
	if (status === 'loading') return <output className='px-6 text-sm'>Cargando recuerdos…</output>;
	if (status === 'failed')
		return (
			<div role='alert' className='space-y-3 px-6 text-sm'>
				<p>No se pudieron cargar los recuerdos.</p>
				<Button
					type='button'
					size='sm'
					onClick={() => {
						setStatus('loading');
						retry((n) => n + 1);
					}}
				>
					Reintentar
				</Button>
			</div>
		);
	if (!rows.length) return <p className='px-6 text-sm'>Todavía no hay recuerdos guardados.</p>;
	return (
		<>
			<div className='px-6'>
				<input
					type='search'
					aria-label='Buscar recuerdos'
					placeholder='Buscar recuerdos…'
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					className='w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus-visible:outline-primary'
				/>
			</div>
			<div className='flex flex-wrap gap-1 px-6'>
				{Object.entries({ '': 'Todos', ...categories }).map(([key, label]) => (
					<Button
						type='button'
						size='sm'
						variant={category === key ? 'secondary' : 'ghost'}
						key={key}
						aria-pressed={category === key}
						onClick={() => setCategory(key)}
					>
						{label}
					</Button>
				))}
			</div>
			<p className='px-6 text-muted-foreground text-xs tabular-nums'>
				{rows.length} de {limit} recuerdos
			</p>
			{error && (
				<p className='px-6 text-destructive text-sm' role='alert'>
					{error}
				</p>
			)}
			<div className='max-h-[48dvh] divide-y divide-border overflow-y-auto px-6'>
				{!filtered.length && <p className='py-4 text-sm'>No hay coincidencias.</p>}
				{filtered.map((row) =>
					editing === row.id ? (
						<div key={row.id} className='space-y-2 py-3'>
							<input
								type='text'
								aria-label='Texto del recuerdo'
								maxLength={180}
								value={text}
								onChange={(e) => setText(e.target.value)}
								className='w-full rounded-lg border border-border bg-background p-2 text-sm'
							/>
							<div className='flex justify-end gap-2'>
								<Button
									type='button'
									size='sm'
									variant='ghost'
									disabled={busy}
									onClick={() => {
										setEditing('');
										setError('');
									}}
								>
									Cancelar
								</Button>
								<Button
									type='button'
									size='sm'
									disabled={busy || !text.trim()}
									onClick={() => update(row.id, { text: text.trim() })}
								>
									Guardar
								</Button>
							</div>
						</div>
					) : (
						<div className='flex flex-wrap items-center gap-2 py-3' key={row.id}>
							<div className='min-w-0 flex-1'>
								<p className='break-words text-muted-foreground text-xs'>
									{!row.active && 'Inactivo · '}
									{categories[row.category]}
									{row.viewer && ` · ${row.viewer}`}
								</p>
								{deleting === row.id && <p className='text-sm'>¿Eliminar de tu cuenta?</p>}
								<p className='break-words text-sm'>{row.text}</p>
							</div>
							{deleting === row.id ? (
								<div className='flex w-full items-center justify-end gap-1 sm:w-auto'>
									<Button
										type='button'
										variant='ghost'
										size='sm'
										disabled={busy}
										onClick={() => setDeleting('')}
									>
										Cancelar
									</Button>
									<Button
										type='button'
										variant='destructive'
										size='sm'
										disabled={busy}
										onClick={() => remove(row.id)}
									>
										Sí, eliminar
									</Button>
								</div>
							) : (
								<>
									<Switch
										checked={row.active}
										aria-label={`Usar recuerdo: ${row.text}`}
										disabled={busy}
										onCheckedChange={(active) => update(row.id, { active })}
									/>
									<Button
										type='button'
										size='icon'
										variant='ghost'
										disabled={busy}
										aria-label='Editar recuerdo'
										onClick={() => {
											setEditing(row.id);
											setText(row.text);
										}}
									>
										<Pencil />
									</Button>
									<Button
										type='button'
										variant='ghost'
										size='icon'
										disabled={busy}
										aria-label='Eliminar recuerdo'
										onClick={() => setDeleting(row.id)}
									>
										<Trash2 />
									</Button>
								</>
							)}
						</div>
					),
				)}
			</div>
		</>
	);
}
