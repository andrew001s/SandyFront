'use client';

import { Button } from '@/components/ui/button';
import { useSupportPurchase } from '@/context/SupportPurchaseContext';
import { Captions } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

export function CaptionsOverlayButton() {
	const supportPurchase = useSupportPurchase();
	const [copied, setCopied] = useState(false);

	const copyCaptionsUrl = async () => {
		try {
			if (!supportPurchase) throw new Error('Inicia sesión para vincular el overlay.');
			const url = await supportPurchase.createOverlayUrl('/overlay/captions');
			await navigator.clipboard.writeText(url);
			setCopied(true);
			toast.success('Fuente de subtítulos copiada', {
				description: 'Añádela a OBS como una Fuente de Navegador independiente.',
			});
			window.setTimeout(() => setCopied(false), 2200);
		} catch {
			toast.error('No se pudo copiar la fuente de subtítulos', {
				description: 'Comprueba la sesión y los permisos del portapapeles.',
			});
		}
	};

	return (
		<Button
			aria-label='Copiar enlace de subtítulos para OBS'
			className='h-8 shrink-0 gap-1.5 bg-background/85 px-2 text-xs'
			onClick={copyCaptionsUrl}
			size='sm'
			variant='ghost'
		>
			<Captions aria-hidden='true' className='size-3.5' />
			<span>{copied ? 'Copiado' : 'Subtítulos OBS'}</span>
		</Button>
	);
}
