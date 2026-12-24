'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { downloadSandyCoreTemplate, normalizeSandyCoreConfig } from '@/lib/sandycore-config';
import { FileJson, Upload } from 'lucide-react';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { OnboardingStepFrame } from './OnboardingStepFrame';
import type { StepProps } from './onboarding.types';
import { useOnboardingDraft } from './useOnboardingDraft';

const presets = [
	{
		name: 'Amigable',
		levels: { kindness: 75, humor: 60, energy: 80, sarcasm: 20 },
		sample: '¡Hola, chat! ¿Qué jugamos hoy?',
	},
	{
		name: 'Sarcástica',
		levels: { kindness: 45, humor: 85, energy: 65, sarcasm: 90 },
		sample: '¿Otra partida? Seguro que esta vez ganamos.',
	},
	{
		name: 'Tranquila',
		levels: { kindness: 85, humor: 35, energy: 25, sarcasm: 10 },
		sample: 'Hola, chat. Hoy vamos a nuestro ritmo.',
	},
];
const traits = [
	['kindness', 'Amabilidad'],
	['humor', 'Humor'],
	['energy', 'Energía'],
	['sarcasm', 'Sarcasmo'],
] as const;
export function SandyCoreStep({ payload }: StepProps) {
	const { data, update } = useOnboardingDraft();
	const profile = data.personaProfile ?? data.sandyCoreConfig?.persona_profile;
	const levels = profile?.trait_levels ?? {};
	const active = presets.find((p) => traits.every(([key]) => p.levels[key] === levels[key]));
	const input = useRef<HTMLInputElement>(null);
	const [error, setError] = useState<string | null>(null);
	const [fileName, setFileName] = useState<string | null>(null);
	const [reading, setReading] = useState(false);
	const [dragging, setDragging] = useState(false);
	const importFile = async (file: File) => {
		setError(null);
		setReading(true);
		try {
			const parsed: unknown = JSON.parse(await file.text());
			if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
				throw new Error('invalid');
			const config = normalizeSandyCoreConfig(parsed);
			if (
				!config.persona_profile ||
				(config.persona_profile.name !== undefined &&
					typeof config.persona_profile.name !== 'string')
			)
				throw new Error('invalid');
			const source = parsed as Record<string, unknown>;
			await update({
				personaProfile: config.persona_profile,
				sandyCoreConfig: {
					...data.sandyCoreConfig,
					...(source.feature_flags !== undefined ? { feature_flags: config.feature_flags } : {}),
					...(source.banned_content !== undefined ||
					source.custom_banned_words !== undefined ||
					source.custom_banned_symbols !== undefined ||
					source.custom_banned_links !== undefined
						? { banned_content: config.banned_content }
						: {}),
				},
			});
			setFileName(file.name);
		} catch {
			setError(
				'No pudimos cargar ese archivo. Comprueba que sea un JSON de personalidad válido o descarga la plantilla para empezar.',
			);
		} finally {
			setReading(false);
		}
	};
	return (
		<OnboardingStepFrame title={data.path ? 'Define su personalidad' : payload.title}>
			<div className='grid items-stretch gap-6 md:grid-cols-[2fr_3fr]'>
				<figure
					data-motion-portrait
					className='flex flex-col items-center justify-end rounded-xl bg-primary/10 pt-4'
				>
					<Image
						alt=''
						src='/avatars/sandy/sandy_idle.png'
						width={260}
						height={350}
						className='h-36 w-auto object-contain md:h-80'
					/>
					<figcaption
						key={active?.name}
						data-motion-caption
						className='w-full border-border border-t bg-card/60 p-4 text-center text-sm'
					>
						{active?.sample ?? 'Elige un estilo para ver un ejemplo.'}
					</figcaption>
				</figure>
				<div data-motion-fields className='min-w-0 space-y-5'>
					<label htmlFor='onboarding-persona-name' className='grid gap-2 font-medium text-sm'>
						Nombre
						<Input
							id='onboarding-persona-name'
							placeholder='Sandy'
							value={profile?.name ?? ''}
							onChange={(e) =>
								void update({ personaProfile: { ...profile, name: e.target.value } })
							}
						/>
					</label>
					<fieldset>
						<legend className='mb-2 font-medium text-sm'>Personalidad inicial</legend>
						<div className='flex flex-wrap gap-2'>
							{presets.map((p) => (
								<Button
									key={p.name}
									type='button'
									variant={active === p ? 'default' : 'outline'}
									aria-pressed={active === p}
									onClick={() =>
										void update({
											personaProfile: { ...profile, trait_levels: { ...levels, ...p.levels } },
										})
									}
								>
									{p.name}
								</Button>
							))}
						</div>
					</fieldset>
					{traits.map(([key, label]) => (
						<label key={key} className='grid grid-cols-[6rem_1fr_2rem] items-center gap-2 text-sm'>
							{label}
							<input
								aria-label={label}
								className='h-7 w-full min-w-0 accent-primary'
								type='range'
								min={0}
								max={100}
								value={levels[key] ?? 50}
								onChange={(e) =>
									void update({
										personaProfile: {
											...profile,
											trait_levels: { ...levels, [key]: e.target.valueAsNumber },
										},
									})
								}
							/>
							<span className='text-right tabular-nums'>{levels[key] ?? '—'}</span>
						</label>
					))}
				</div>
			</div>
			<details className='space-y-4 border-border border-t pt-4'>
				<summary className='cursor-pointer font-medium'>Opciones avanzadas · Importar JSON</summary>
				<div className='flex flex-wrap items-center justify-between gap-4 border-border border-b pb-5'>
					<div className='min-w-0 space-y-1'>
						<p className='font-medium text-sm'>Personalidad actual</p>
						<p className='break-words font-semibold text-base'>
							{profile?.name || 'Sin personalidad cargada'}
						</p>
						<p className='text-muted-foreground text-sm leading-relaxed'>
							{profile
								? 'Puedes reemplazarla cargando otro archivo.'
								: 'Usa la plantilla para definir su nombre, su tono y sus reglas.'}
						</p>
					</div>
					<Button
						type='button'
						variant='outline'
						className='min-h-11'
						onClick={downloadSandyCoreTemplate}
					>
						<FileJson aria-hidden='true' className='size-4' />
						Descargar plantilla
					</Button>
				</div>
				<button
					type='button'
					disabled={reading}
					onClick={() => input.current?.click()}
					onDragOver={(event) => {
						event.preventDefault();
						setDragging(true);
					}}
					onDragLeave={() => setDragging(false)}
					onDrop={(event) => {
						event.preventDefault();
						setDragging(false);
						const file = event.dataTransfer.files[0];
						if (file && !reading) void importFile(file);
					}}
					className={`flex min-h-48 w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2 disabled:opacity-60 ${dragging ? 'border-primary bg-primary/10' : 'border-border bg-background/50 hover:border-primary/60 hover:bg-muted/50'}`}
				>
					<Upload aria-hidden='true' className='size-6 text-primary' />
					<span className='font-semibold'>
						{reading ? 'Leyendo archivo...' : 'Arrastra tu archivo JSON aquí'}
					</span>
					<span className='text-muted-foreground text-sm'>o pulsa para seleccionarlo</span>
				</button>
				<input
					ref={input}
					type='file'
					accept='.json,application/json'
					aria-label='Archivo de personalidad JSON'
					className='hidden'
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = '';
						if (file) void importFile(file);
					}}
				/>
				{fileName && (
					<p aria-live='polite' className='break-words text-muted-foreground text-sm'>
						Archivo incorporado al borrador: {fileName}. Se guardará al seguir.
					</p>
				)}
				{error && (
					<p role='alert' className='text-sm'>
						{error}
					</p>
				)}
				<p className='text-muted-foreground text-sm leading-relaxed'>
					La importación reemplaza la personalidad. Si el archivo incluye módulos o filtros, también
					se incorporan al guardar. Puedes decidir después y configurarlo desde Ajustes.
				</p>
			</details>
		</OnboardingStepFrame>
	);
}
