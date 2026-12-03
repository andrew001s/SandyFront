'use client';

import { getSettings, saveSettings } from '@/api/settings';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { SavedCharacterProfile } from '@/lib/character-profiles';
import {
	type SandyCoreConfig,
	downloadSandyCoreTemplate,
	normalizeSandyCoreConfig,
} from '@/lib/sandycore-config';
import { getStoredEdgeTtsConfig, getStoredLocalTtsConfig } from '@/lib/tts-provider';
import { cn } from '@/lib/utils';
import { useAuth } from '@clerk/nextjs';
import {
	BookmarkPlus,
	CheckCircle2,
	Download,
	FileJson,
	Play,
	Sparkles,
	Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

type SandyCoreConfigPanelProps = {
	config: SandyCoreConfig;
	voice: { provider: SavedCharacterProfile['tts_provider']; voiceId: string; language: string };
	onConfigChange: (config: SandyCoreConfig) => void;
	onApplyProfile: (profile: SavedCharacterProfile) => void;
};

export function SandyCoreConfigPanel({
	config,
	voice,
	onConfigChange,
	onApplyProfile,
}: SandyCoreConfigPanelProps) {
	const { getToken, isLoaded: isAuthLoaded, isSignedIn } = useAuth();
	const [isDragging, setIsDragging] = useState(false);
	const [fileName, setFileName] = useState<string | null>(null);
	const [savedProfiles, setSavedProfiles] = useState<SavedCharacterProfile[]>([]);
	const [profileName, setProfileName] = useState('');
	const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'saving' | 'error'>(
		'loading',
	);
	const fileInputRef = useRef<HTMLInputElement>(null);

	const loadProfiles = useCallback(async () => {
		if (!isAuthLoaded) return;
		if (!isSignedIn) {
			setSavedProfiles([]);
			setProfileStatus('error');
			return;
		}
		setProfileStatus('loading');
		try {
			const token = await getToken();
			const response = await getSettings({ token });
			setSavedProfiles(response.settings?.character_profiles ?? []);
			setProfileStatus('ready');
		} catch (error) {
			console.error('No se pudieron cargar los perfiles de personaje:', error);
			setProfileStatus('error');
		}
	}, [getToken, isAuthLoaded, isSignedIn]);

	useEffect(() => {
		void loadProfiles();
	}, [loadProfiles]);

	const persistProfiles = async (next: SavedCharacterProfile[]) => {
		setProfileStatus('saving');
		try {
			const token = await getToken();
			const response = await saveSettings({ character_profiles: next }, { token });
			setSavedProfiles(response.settings?.character_profiles ?? next);
			setProfileStatus('ready');
			return true;
		} catch (error) {
			console.error('No se pudieron guardar los perfiles de personaje:', error);
			setProfileStatus('error');
			return false;
		}
	};

	const saveCurrentProfile = async () => {
		const name = profileName.trim().slice(0, 28);
		if (!name || profileStatus !== 'ready') return;
		const existing = savedProfiles.find(
			(profile) => profile.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
		);
		if (!existing && savedProfiles.length >= 50) {
			toast.error('Tu cuenta ya tiene el máximo de 50 perfiles.');
			return;
		}
		const profile: SavedCharacterProfile = {
			id: existing?.id ?? globalThis.crypto?.randomUUID?.() ?? `character-${Date.now()}`,
			name,
			persona_profile: config.persona_profile,
			tts_provider: voice.provider,
			voice_id: voice.voiceId,
			language: voice.language,
			edge_tts: getStoredEdgeTtsConfig(),
			local_tts_voice: getStoredLocalTtsConfig().voice,
		};
		const next = [...savedProfiles.filter((item) => item.id !== profile.id), profile];
		if (await persistProfiles(next)) {
			setProfileName('');
			toast.success(`Perfil "${name}" guardado en tu cuenta`);
		}
	};

	const removeProfile = async (id: string) => {
		if (profileStatus !== 'ready') return;
		await persistProfiles(savedProfiles.filter((profile) => profile.id !== id));
	};

	const applyProfile = (profile: SavedCharacterProfile) => {
		onConfigChange({ ...config, persona_profile: profile.persona_profile });
		onApplyProfile(profile);
		toast.success(`Perfil "${profile.name}" aplicado. Guarda los ajustes para activarlo.`);
	};

	const applyConfig = (parsed: unknown, name?: string) => {
		try {
			onConfigChange(normalizeSandyCoreConfig(parsed));
			setFileName(name ?? null);
			toast.success('Configuración cargada del archivo');
		} catch {
			toast.error('El archivo no contiene un JSON válido');
		}
	};

	const handleFile = (file: File) => {
		const reader = new FileReader();
		reader.onload = () => {
			try {
				const parsed: unknown = JSON.parse(String(reader.result));
				applyConfig(parsed, file.name);
			} catch {
				toast.error('El archivo no contiene un JSON válido');
			}
		};
		reader.readAsText(file);
	};

	const handleDrop = (event: React.DragEvent<HTMLButtonElement>) => {
		event.preventDefault();
		setIsDragging(false);
		const file = event.dataTransfer.files?.[0];
		if (file) {
			handleFile(file);
		}
	};

	const personaName = config.persona_profile?.name ?? 'Sin personalidad cargada';
	const hasConfig = Boolean(config.persona_profile);

	return (
		<Card className='h-full overflow-hidden border-border/60 bg-card/90 shadow-[0_24px_80px_-36px_rgba(15,23,42,0.18)] backdrop-blur-xl'>
			<CardHeader className='space-y-4 border-border/50 border-b px-5 py-5 sm:px-6'>
				<div className='flex items-start justify-between gap-4'>
					<div className='flex min-w-0 items-start gap-4'>
						<div className='flex size-11 items-center justify-center rounded-2xl border border-border/70 bg-background/80 text-violet-600 shadow-sm'>
							<Sparkles className='size-5' />
						</div>
						<div className='space-y-1'>
							<CardTitle className='text-xl'>Personalidad de la VTuber</CardTitle>
							<CardDescription className='max-w-xl'>
								Descarga la plantilla, rellénala con la personalidad y los prompts de tu VTuber y
								arrástrala aquí para cargarla.
							</CardDescription>
						</div>
					</div>
					<Badge
						variant='outline'
						className={
							hasConfig
								? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
								: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
						}
					>
						{hasConfig ? 'Personalidad cargada' : 'Sin personalidad'}
					</Badge>
				</div>
			</CardHeader>
			<CardContent className='space-y-6 px-5 py-5 sm:px-6'>
				<div className='grid gap-4 sm:grid-cols-1'>
					<div className='rounded-2xl border border-border/60 bg-background/60 p-4'>
						<div className='flex items-center gap-2 font-semibold text-muted-foreground text-xs uppercase tracking-[0.2em]'>
							<FileJson className='size-4 text-violet-600 dark:text-[#A78BFA]' />
							Personalidad cargada
						</div>
						<p className='mt-2 font-medium text-lg'>{personaName}</p>
						{config.persona_profile?.archetype ? (
							<p className='text-muted-foreground text-sm'>{config.persona_profile.archetype}</p>
						) : (
							<p className='text-muted-foreground text-sm'>
								Usará el fallback genérico del backend.
							</p>
						)}
					</div>
				</div>

				<button
					type='button'
					onClick={() => fileInputRef.current?.click()}
					onDragOver={(event) => {
						event.preventDefault();
						setIsDragging(true);
					}}
					onDragLeave={() => setIsDragging(false)}
					onDrop={handleDrop}
					className={cn(
						'flex w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-10 text-center outline-none transition-all focus-visible:ring-2 focus-visible:ring-violet-500/50',
						isDragging
							? 'border-violet-500 bg-violet-500/10'
							: 'border-border/60 bg-background/60 hover:border-violet-500/50 hover:bg-violet-500/5',
					)}
				>
					<div className='flex size-14 items-center justify-center rounded-2xl border border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-[#A78BFA]'>
						<FileJson className='size-7' />
					</div>
					<div>
						<p className='font-medium'>
							{fileName ? `Archivo cargado: ${fileName}` : 'Arrastra tu archivo JSON aquí'}
						</p>
						<p className='text-muted-foreground text-sm'>
							{fileName
								? 'Suéltalo para reemplazar la configuración actual'
								: 'o haz clic para seleccionarlo'}
						</p>
					</div>
					{hasConfig && !fileName ? (
						<div className='flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-emerald-600 text-xs dark:text-emerald-400'>
							<CheckCircle2 className='size-3.5' />
							Usando la configuración guardada
						</div>
					) : null}
				</button>
				<input
					ref={fileInputRef}
					type='file'
					accept='.json,application/json'
					className='hidden'
					onChange={(event) => {
						const file = event.target.files?.[0];
						if (file) {
							handleFile(file);
						}
						event.target.value = '';
					}}
				/>
				<div className='flex flex-col gap-3 sm:flex-row sm:flex-wrap'>
					<Button type='button' variant='outline' onClick={downloadSandyCoreTemplate}>
						<Download className='size-4' />
						Descargar plantilla
					</Button>
				</div>

				<section
					aria-label='Perfiles de personaje'
					className='space-y-3 rounded-2xl border border-border/60 bg-background/60 p-4'
				>
					<div className='flex flex-wrap items-start justify-between gap-3'>
						<div>
							<h3 className='font-semibold text-sm'>Perfiles de personaje</h3>
							<p className='mt-1 text-muted-foreground text-xs'>
								Guarda personalidad y voz en tu cuenta para cambiar entre personajes.
							</p>
						</div>
						<div className='flex gap-1.5'>
							<input
								aria-label='Nombre del perfil de personaje'
								className='h-9 w-36 rounded-md border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'
								maxLength={28}
								onChange={(event) => setProfileName(event.target.value)}
								onKeyDown={(event) => {
									if (event.key === 'Enter') void saveCurrentProfile();
								}}
								placeholder='Nombre'
								value={profileName}
							/>
							<Button
								aria-label='Guardar perfil actual en la cuenta'
								disabled={!profileName.trim() || profileStatus !== 'ready'}
								onClick={() => void saveCurrentProfile()}
								size='icon'
								title='Guarda la personalidad y la voz seleccionadas'
								variant='outline'
							>
								<BookmarkPlus className='size-4' />
							</Button>
						</div>
					</div>
					<p className='text-[11px] text-muted-foreground'>
						No incluye claves de API ni la dirección de tu servidor local.
					</p>
					{profileStatus === 'loading' ? (
						<p className='text-muted-foreground text-xs'>Cargando perfiles de tu cuenta…</p>
					) : profileStatus === 'error' ? (
						<div className='flex items-center justify-between gap-2 text-xs'>
							<p role='alert' className='text-destructive'>
								No se pudo actualizar la biblioteca.
							</p>
							<Button onClick={() => void loadProfiles()} size='sm' variant='outline'>
								Reintentar
							</Button>
						</div>
					) : profileStatus === 'saving' ? (
						<p aria-live='polite' className='text-muted-foreground text-xs'>
							Guardando en tu cuenta…
						</p>
					) : savedProfiles.length > 0 ? (
						<ul className='max-h-40 space-y-1.5 overflow-y-auto'>
							{savedProfiles.map((profile) => (
								<li className='flex items-center gap-1.5' key={profile.id}>
									<Button
										aria-label={`Aplicar perfil ${profile.name}`}
										className='min-w-0 flex-1 justify-start'
										onClick={() => applyProfile(profile)}
										size='sm'
										variant='secondary'
									>
										<Play className='size-3.5 shrink-0' />
										<span className='truncate'>{profile.name}</span>
									</Button>
									<Button
										aria-label={`Eliminar perfil ${profile.name}`}
										disabled={profileStatus !== 'ready'}
										onClick={() => void removeProfile(profile.id)}
										size='icon'
										title={`Eliminar ${profile.name}`}
										variant='ghost'
									>
										<Trash2 className='size-3.5' />
									</Button>
								</li>
							))}
						</ul>
					) : (
						<p className='text-muted-foreground text-xs'>Aún no guardaste perfiles.</p>
					)}
				</section>
			</CardContent>
		</Card>
	);
}
