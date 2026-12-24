import { MotionWords } from '@/components/ui/MotionWords';
import { Button } from '@/components/ui/button';
import { Save } from 'lucide-react';

type SettingsHeaderProps = {
	isBusy: boolean;
	isSaving: boolean;
	onSave: () => void;
};

export function SettingsHeader({ isBusy, isSaving, onSave }: SettingsHeaderProps) {
	return (
		<div className='flex flex-wrap items-center justify-between gap-3'>
			<h1 className='font-semibold text-2xl tracking-tight'>
				<MotionWords text='Configuración' />
			</h1>
			<Button
				onClick={onSave}
				disabled={isBusy}
				className='gap-2 rounded-lg bg-primary font-sans font-semibold text-primary-foreground text-xs shadow-xs hover:bg-primary/90'
			>
				<Save className='size-3.5' />
				<span>{isSaving ? 'Guardando...' : 'Guardar cambios'}</span>
			</Button>
		</div>
	);
}
