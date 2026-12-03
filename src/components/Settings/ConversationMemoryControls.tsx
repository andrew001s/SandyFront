'use client';

import { clearConversationMemory, getConversationMemory } from '@/api/conversationMemory';
import { Button } from '@/components/ui/button';
import { useAuth } from '@clerk/nextjs';
import { Download, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

export function ConversationMemoryControls() {
	const { getToken, isLoaded, isSignedIn } = useAuth();
	const [entries, setEntries] = useState<string[]>([]);
	const [enabled, setEnabled] = useState(true);
	const [isLoading, setIsLoading] = useState(true);
	const [isClearing, setIsClearing] = useState(false);
	const [hasError, setHasError] = useState(false);

	const refresh = useCallback(async () => {
		if (!isLoaded) return;
		if (!isSignedIn) {
			setEntries([]);
			setIsLoading(false);
			return;
		}
		setIsLoading(true);
		setHasError(false);
		try {
			const data = await getConversationMemory(await getToken());
			setEnabled(data.enabled);
			setEntries(data.entries);
		} catch (error) {
			console.error('No se pudo cargar el contexto de conversación:', error);
			setHasError(true);
		} finally {
			setIsLoading(false);
		}
	}, [getToken, isLoaded, isSignedIn]);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const exportMemory = () => {
		const blob = new Blob(
			[JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2)],
			{ type: 'application/json' },
		);
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = 'sandy-conversation-memory.json';
		link.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 0);
	};

	const clearMemory = async () => {
		setIsClearing(true);
		try {
			const result = await clearConversationMemory(await getToken());
			setEntries([]);
			toast.success(`Contexto borrado (${result.deleted} mensajes).`);
		} catch (error) {
			console.error('No se pudo borrar el contexto de conversación:', error);
			toast.error('No se pudo borrar el contexto.');
		} finally {
			setIsClearing(false);
		}
	};

	return (
		<div className='space-y-2 rounded-lg border border-border/60 bg-muted/20 p-3'>
			<div className='flex flex-wrap items-center justify-between gap-2'>
				<div className='text-xs'>
					<p className='font-medium'>Contexto actual</p>
					<p className='text-muted-foreground'>
						{isLoading
							? 'Cargando…'
							: hasError
								? 'No se pudo consultar el contexto.'
								: !isSignedIn
									? 'Inicia sesión para administrar el contexto.'
									: enabled
										? `${entries.length} mensajes temporales en SandyCore.`
										: 'Memoria desactivada; no se conserva contexto.'}
					</p>
				</div>
				<div className='flex items-center gap-1'>
					<Button
						aria-label='Actualizar contexto'
						disabled={isLoading || !isSignedIn}
						onClick={() => void refresh()}
						size='icon'
						title='Actualizar'
						variant='ghost'
					>
						<RefreshCw className='size-3.5' />
					</Button>
					<Button
						disabled={entries.length === 0 || isLoading}
						onClick={exportMemory}
						size='sm'
						variant='outline'
					>
						<Download className='mr-1.5 size-3.5' />
						Exportar
					</Button>
					<Button
						disabled={entries.length === 0 || isClearing || isLoading}
						onClick={() => void clearMemory()}
						size='sm'
						variant='outline'
					>
						<Trash2 className='mr-1.5 size-3.5' />
						{isClearing ? 'Borrando…' : 'Borrar'}
					</Button>
				</div>
			</div>
			<p className='text-[10px] text-muted-foreground'>
				Solo se conservan los últimos turnos en memoria temporal del backend; no se guardan en la
				base de datos ni sobreviven a un reinicio del servicio.
			</p>
		</div>
	);
}
