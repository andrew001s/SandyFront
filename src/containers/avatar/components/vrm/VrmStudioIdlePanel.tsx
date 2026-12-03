'use client';

import { getSettings, saveSettings } from '@/api/settings';
import { Button } from '@/components/ui/button';
import {
	DEFAULT_VRM_IDLE_SETTINGS,
	VRM_IDLE_PRESETS,
	type VrmIdleSettings,
	clearLegacySavedVrmIdlePresets,
	getLegacySavedVrmIdlePresets,
	normalizeSavedVrmIdlePresets,
	upsertVrmIdlePreset,
} from '@/lib/avatar/vrmIdle';
import { vrmManager } from '@/lib/avatar/vrmManager';
import { useAuth } from '@clerk/nextjs';
import { BookmarkPlus, RotateCcw, Trash2, Wind, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
	onClose: () => void;
}

export function VrmStudioIdlePanel({ onClose }: Props) {
	const { getToken, isLoaded: isAuthLoaded, isSignedIn, userId } = useAuth();
	const [settings, setSettings] = useState<VrmIdleSettings>(() => vrmManager.getIdleSettings());
	const [savedPresets, setSavedPresets] = useState<ReturnType<typeof normalizeSavedVrmIdlePresets>>(
		[],
	);
	const [presetStatus, setPresetStatus] = useState<
		'loading' | 'ready' | 'saving' | 'error' | 'signed_out'
	>('loading');
	const [presetName, setPresetName] = useState('');
	const [presetSaveError, setPresetSaveError] = useState<'name' | 'limit' | null>(null);
	const [reloadPresets, setReloadPresets] = useState(0);
	const currentUserId = useRef(userId);
	currentUserId.current = userId;

	useEffect(() => {
		return vrmManager.subscribe(() => setSettings(vrmManager.getIdleSettings()));
	}, []);
	useEffect(() => {
		let cancelled = false;
		setPresetStatus('loading');
		setSavedPresets([]);
		if (!isAuthLoaded) return;
		if (!isSignedIn || !userId) {
			setPresetStatus('signed_out');
			return;
		}

		void (async () => {
			try {
				const token = await getToken();
				const response = await getSettings({ token });
				if (cancelled || currentUserId.current !== userId) return;
				let presets = normalizeSavedVrmIdlePresets(response.settings?.vrm_idle_presets);
				if (presets.length === 0) {
					const legacyPresets = getLegacySavedVrmIdlePresets();
					if (legacyPresets.length > 0) {
						const migrated = await saveSettings({ vrm_idle_presets: legacyPresets }, { token });
						if (cancelled || currentUserId.current !== userId) return;
						presets = normalizeSavedVrmIdlePresets(
							migrated.settings?.vrm_idle_presets ?? legacyPresets,
						);
						clearLegacySavedVrmIdlePresets();
					}
				}
				if (cancelled || currentUserId.current !== userId) return;
				setSavedPresets(presets);
				setPresetStatus('ready');
			} catch (error) {
				if (cancelled) return;
				console.error('No se pudieron cargar los estilos idle:', error);
				setPresetStatus('error');
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [getToken, isAuthLoaded, isSignedIn, reloadPresets, userId]);

	const update = (patch: Partial<VrmIdleSettings>) => {
		const next = { ...settings, ...patch };
		setSettings(next);
		vrmManager.setIdleSettings(patch);
	};

	const reset = () => {
		setSettings({ ...DEFAULT_VRM_IDLE_SETTINGS });
		vrmManager.setIdleSettings(DEFAULT_VRM_IDLE_SETTINGS);
	};
	const activePreset = VRM_IDLE_PRESETS.find(
		({ settings: preset }) =>
			settings.breathAmount === preset.breathAmount &&
			settings.swayAmount === preset.swayAmount &&
			settings.speed === preset.speed,
	);
	const selectPreset = (preset: (typeof VRM_IDLE_PRESETS)[number]) => {
		const next = {
			...preset.settings,
			enabled: settings.enabled,
			smoothSeconds: settings.smoothSeconds,
		};
		setSettings(next);
		vrmManager.setIdleSettings(next);
	};
	const selectSavedPreset = (preset: (typeof savedPresets)[number]) => {
		const next = {
			...settings,
			...preset.settings,
		};
		setSettings(next);
		vrmManager.setIdleSettings(next);
	};
	const persistPresets = async (
		next: NonNullable<ReturnType<typeof upsertVrmIdlePreset>>,
	): Promise<boolean> => {
		if (!userId || presetStatus !== 'ready') return false;
		const accountId = userId;
		setPresetStatus('saving');
		try {
			const token = await getToken();
			if (currentUserId.current !== accountId) return false;
			const response = await saveSettings({ vrm_idle_presets: next }, { token });
			if (currentUserId.current !== accountId) return false;
			setSavedPresets(normalizeSavedVrmIdlePresets(response.settings?.vrm_idle_presets ?? next));
			setPresetStatus('ready');
			return true;
		} catch (error) {
			console.error('No se pudieron guardar los estilos idle:', error);
			if (currentUserId.current === accountId) setPresetStatus('error');
			return false;
		}
	};
	const saveCurrentPreset = () => {
		if (!presetName.trim()) {
			setPresetSaveError('name');
			return;
		}
		const next = upsertVrmIdlePreset(savedPresets, presetName, settings);
		if (!next) {
			setPresetSaveError('limit');
			return;
		}
		setPresetSaveError(null);
		void persistPresets(next).then((saved) => {
			if (saved) setPresetName('');
		});
	};
	const removeSavedPreset = (id: string) => {
		void persistPresets(savedPresets.filter((preset) => preset.id !== id));
	};

	const rangeControl = (
		key: 'breathAmount' | 'swayAmount' | 'speed',
		label: string,
		value: number,
		min: number,
		max: number,
		step: number,
		format: (value: number) => string,
	) => (
		<label className='block space-y-1.5'>
			<span className='flex items-center justify-between gap-3 text-xs'>
				<span className='font-medium text-foreground'>{label}</span>
				<output className='font-mono text-muted-foreground tabular-nums'>{format(value)}</output>
			</span>
			<input
				aria-label={label}
				className='h-1.5 w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40'
				disabled={!settings.enabled}
				max={max}
				min={min}
				onChange={(event) =>
					update({ [key]: Number(event.target.value) } as Partial<VrmIdleSettings>)
				}
				step={step}
				type='range'
				value={value}
			/>
		</label>
	);

	return (
		<section
			aria-label='Configuración del idle del avatar'
			className='w-80 max-w-[calc(100vw-3rem)] space-y-3 rounded-xl border border-border/80 bg-background/95 p-3.5 text-foreground shadow-xl backdrop-blur-md sm:w-88'
		>
			<header className='flex items-center justify-between border-border/60 border-b pb-2.5'>
				<div className='flex items-center gap-2'>
					<Wind aria-hidden='true' className='size-4 text-primary' />
					<div>
						<h2 className='font-bold font-display text-sm'>Idle del avatar</h2>
						<p className='text-[11px] text-muted-foreground'>Respiración y balanceo suave</p>
					</div>
				</div>
				<div className='flex items-center gap-1'>
					<Button
						aria-label='Restaurar valores iniciales del idle'
						onClick={reset}
						size='icon'
						title='Restaurar valores iniciales'
						variant='ghost'
					>
						<RotateCcw className='size-3.5' />
					</Button>
					<Button aria-label='Cerrar ajustes de idle' onClick={onClose} size='icon' variant='ghost'>
						<X className='size-3.5' />
					</Button>
				</div>
			</header>

			<label className='flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 px-3 py-2'>
				<span>
					<span className='block font-medium text-xs'>Animación idle</span>
					<span className='block text-[11px] text-muted-foreground'>
						{settings.enabled ? 'Activa en el modelo VRM' : 'Pausada'}
					</span>
				</span>
				<input
					aria-label='Activar animación idle'
					checked={settings.enabled}
					className='size-4 accent-primary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2'
					onChange={(event) => update({ enabled: event.target.checked })}
					type='checkbox'
				/>
			</label>

			<div className='space-y-2'>
				<div className='flex items-center justify-between gap-2'>
					<p className='font-medium text-xs'>Estilo de movimiento</p>
					<span className='text-[10px] text-muted-foreground'>
						{activePreset?.label ?? 'Personalizado'}
					</span>
				</div>
				<fieldset className='grid grid-cols-3 gap-1.5'>
					<legend className='sr-only'>Presets de movimiento idle</legend>
					{VRM_IDLE_PRESETS.map((preset) => {
						const selected = activePreset?.id === preset.id;
						return (
							<button
								aria-pressed={selected}
								className={`min-h-8 rounded-md border px-2 text-[11px] transition-colors ${selected ? 'border-primary bg-primary/10 text-primary' : 'border-border/70 bg-muted/20 text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`}
								key={preset.id}
								onClick={() => selectPreset(preset)}
								title={preset.description}
								type='button'
							>
								{preset.label}
							</button>
						);
					})}
				</fieldset>
			</div>

			<div className='space-y-2'>
				<p className='font-medium text-xs'>Mis estilos</p>
				<div className='flex gap-1.5'>
					<input
						aria-label='Nombre del estilo idle'
						className='h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring'
						maxLength={28}
						onChange={(event) => {
							setPresetName(event.target.value);
							setPresetSaveError(null);
						}}
						onKeyDown={(event) => {
							if (event.key === 'Enter') saveCurrentPreset();
						}}
						placeholder='Guardar con un nombre'
						value={presetName}
					/>
					<Button
						aria-label='Guardar estilo de movimiento'
						disabled={!presetName.trim() || presetStatus !== 'ready'}
						onClick={saveCurrentPreset}
						size='icon'
						title='Guardar estilo actual'
						variant='outline'
					>
						<BookmarkPlus className='size-3.5' />
					</Button>
				</div>
				{presetSaveError && (
					<p className='text-[10px] text-destructive'>
						{presetSaveError === 'name'
							? 'Escribe un nombre para el estilo.'
							: 'Llegaste al máximo de 50 estilos guardados.'}
					</p>
				)}
				{presetStatus === 'loading' && (
					<p className='text-[10px] text-muted-foreground'>Cargando estilos de tu cuenta…</p>
				)}
				{presetStatus === 'saving' && (
					<p className='text-[10px] text-muted-foreground'>Guardando en tu cuenta…</p>
				)}
				{presetStatus === 'signed_out' && (
					<p className='text-[10px] text-muted-foreground'>
						Inicia sesión para sincronizar tus estilos.
					</p>
				)}
				{presetStatus === 'error' && (
					<div className='flex items-center justify-between gap-2 text-[10px] text-destructive'>
						<span>No se pudieron sincronizar tus estilos.</span>
						<Button
							onClick={() => setReloadPresets((value) => value + 1)}
							size='sm'
							variant='ghost'
						>
							Reintentar
						</Button>
					</div>
				)}
				{savedPresets.length > 0 && (
					<ul className='space-y-1'>
						{savedPresets.map((preset) => {
							const selected =
								settings.breathAmount === preset.settings.breathAmount &&
								settings.swayAmount === preset.settings.swayAmount &&
								settings.speed === preset.settings.speed;
							return (
								<li className='flex items-center gap-1.5' key={preset.id}>
									<button
										aria-pressed={selected}
										className={`min-h-8 min-w-0 flex-1 truncate rounded-md border px-2 text-left text-[11px] ${selected ? 'border-primary bg-primary/10 text-primary' : 'border-border/70 bg-muted/20 text-muted-foreground hover:bg-muted/60 hover:text-foreground'}`}
										onClick={() => selectSavedPreset(preset)}
										title={`Aplicar estilo ${preset.name}`}
										type='button'
									>
										{preset.name}
									</button>
									<Button
										aria-label={`Eliminar estilo ${preset.name}`}
										disabled={presetStatus !== 'ready'}
										onClick={() => removeSavedPreset(preset.id)}
										size='icon'
										title={`Eliminar ${preset.name}`}
										variant='ghost'
									>
										<Trash2 className='size-3.5' />
									</Button>
								</li>
							);
						})}
					</ul>
				)}
				<p className='text-[10px] text-muted-foreground'>
					Se sincronizan con tu cuenta; guardar con el mismo nombre reemplaza el estilo.
				</p>
			</div>

			<div className='space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3'>
				{rangeControl(
					'breathAmount',
					'Respiración',
					settings.breathAmount,
					0,
					2,
					0.05,
					(v) => `${Math.round(v * 100)}%`,
				)}
				{rangeControl(
					'swayAmount',
					'Balanceo',
					settings.swayAmount,
					0,
					2,
					0.05,
					(v) => `${Math.round(v * 100)}%`,
				)}
				{rangeControl(
					'speed',
					'Velocidad',
					settings.speed,
					0.25,
					2,
					0.05,
					(v) => `${v.toFixed(2)}×`,
				)}
			</div>
		</section>
	);
}
