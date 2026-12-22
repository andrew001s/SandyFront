import { saveSettings } from '@/api/settings';
import { Button } from '@/components/ui/button';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useState } from 'react';
import { AutonomyControls, type Smart } from './AutonomyControls';

export function LiveAutonomy({ connected }: { connected: string[] }) {
	const { settings, refreshSettings } = useAppSettings();
	const [draft, setDraft] = useState<Smart>();
	const [status, setStatus] = useState('');
	async function apply() {
		if (!draft || !settings) return;
		setStatus('Guardando…');
		try {
			await saveSettings({
				smart_chat: { ...settings.smart_chat, autonomy: draft.autonomy, options: draft.options },
			});
			await refreshSettings();
			setDraft(undefined);
			setStatus('Cambios aplicados.');
		} catch {
			setStatus('No se pudieron aplicar los cambios. Inténtalo de nuevo.');
		}
	}
	return (
		<fieldset disabled={!settings || status === 'Guardando…'} className='space-y-3'>
			<AutonomyControls
				connected={connected}
				value={draft ?? settings?.smart_chat}
				update={(next) => {
					setDraft(next);
					setStatus('');
				}}
			/>
			<div className='flex items-center justify-end gap-3'>
				<output className='text-sm'>{status}</output>
				<Button type='button' disabled={!draft} onClick={apply}>
					Aplicar en directo
				</Button>
			</div>
		</fieldset>
	);
}
