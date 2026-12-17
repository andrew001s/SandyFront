import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PersonaProfile } from '@/lib/persona-profile';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { PersonaGuidance } from './PersonaGuidance';
import { PersonaTraits } from './PersonaTraits';

export function PersonaEditor({
	profile = {},
	onChange,
}: { profile?: PersonaProfile; onChange: (next: PersonaProfile) => void }) {
	const identity = [
		['name', 'Nombre'],
		['age', 'Edad'],
		['nationality', 'Nacionalidad'],
		['archetype', 'Arquetipo'],
	] as const;
	const prefix = useId();
	const [drafts, setDrafts] = useState<Record<string, string>>({});
	const style = profile.speech_style ?? {};
	const [person, setPerson] = useState('');
	const [bond, setBond] = useState('');
	const name = person.trim();
	const relationships = profile.relationships ?? {};
	return (
		<div className='@container space-y-6 [&_fieldset]:min-w-0 [&_input]:text-foreground [&_label]:min-w-0 [&_label]:text-muted-foreground [&_legend]:text-base'>
			<fieldset className='grid @sm:grid-cols-2 gap-3'>
				<legend className='mb-3 font-semibold text-sm'>Identidad</legend>
				{identity.map(([key, label]) => (
					<label htmlFor={`${prefix}-${key}`} key={key} className='grid gap-1.5 text-sm'>
						{label}
						<Input
							id={`${prefix}-${key}`}
							placeholder={key === 'archetype' ? 'Ej. Detective con humor seco' : undefined}
							value={profile[key] ?? ''}
							onChange={(e) => onChange({ ...profile, [key]: e.target.value })}
						/>
					</label>
				))}
			</fieldset>
			<label className='grid gap-1.5 text-sm'>
				Historia
				<textarea
					className='min-h-28 resize-y rounded-md border border-input bg-transparent p-3 text-foreground leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 dark:bg-input/30'
					placeholder='¿De dónde viene tu personaje? ¿Qué le motiva?'
					value={profile.background_vibe ?? ''}
					onChange={(e) => onChange({ ...profile, background_vibe: e.target.value })}
				/>
			</label>
			<hr className='border-border' />
			<fieldset className='grid @sm:grid-cols-2 gap-3'>
				<legend className='mb-3 font-semibold text-sm'>Gustos</legend>
				{(
					[
						['food', 'Comida favorita'],
						['music', 'Música favorita'],
					] as const
				).map(([key, label]) => (
					<label htmlFor={`${prefix}-${key}`} key={key} className='grid gap-1.5 text-sm'>
						{label}
						<Input
							id={`${prefix}-${key}`}
							value={profile.favorites?.[key] ?? ''}
							onChange={(e) =>
								onChange({ ...profile, favorites: { ...profile.favorites, [key]: e.target.value } })
							}
						/>
					</label>
				))}
			</fieldset>
			<hr className='border-border' />
			<fieldset className='space-y-3'>
				<legend className='font-semibold text-sm'>Relaciones</legend>
				{Object.entries(relationships).map(([key, value]) => (
					<div key={key} className='flex items-center gap-2 text-sm'>
						<span className='w-1/3 shrink-0 break-words'>{key}</span>
						<Input
							aria-label={`Relación con ${key}`}
							value={value}
							onChange={(e) =>
								onChange({ ...profile, relationships: { ...relationships, [key]: e.target.value } })
							}
						/>
						<Button
							type='button'
							variant='ghost'
							size='icon'
							aria-label={`Eliminar relación con ${key}`}
							onClick={() => {
								const next = { ...relationships };
								Reflect.deleteProperty(next, key);
								onChange({ ...profile, relationships: next });
							}}
						>
							<X />
						</Button>
					</div>
				))}
				<div className='grid @lg:grid-cols-[1fr_1fr_auto] gap-2'>
					<Input
						aria-label='Persona'
						placeholder='Nombre de la persona'
						value={person}
						onChange={(e) => setPerson(e.target.value)}
					/>
					<Input
						aria-label='Relación'
						placeholder='Ej. Amiga de la infancia'
						value={bond}
						onChange={(e) => setBond(e.target.value)}
					/>
					<Button
						type='button'
						variant='outline'
						disabled={!name || !bond.trim() || Object.hasOwn(relationships, name)}
						onClick={() => {
							onChange({ ...profile, relationships: { ...relationships, [name]: bond.trim() } });
							setPerson('');
							setBond('');
						}}
					>
						<Plus aria-hidden='true' />
						Añadir relación
					</Button>
				</div>
			</fieldset>
			<hr className='border-border' />
			<PersonaTraits
				levels={profile.trait_levels}
				onChange={(trait_levels) => onChange({ ...profile, trait_levels })}
			/>
			<hr className='border-border' />
			<fieldset className='grid gap-3'>
				<legend className='mb-3 font-semibold text-sm'>Forma de hablar</legend>
				<label htmlFor={`${prefix}-tone`} className='grid gap-1.5 text-sm'>
					Tono
					<Input
						id={`${prefix}-tone`}
						placeholder='Ej. Cercano, con un toque de ironía'
						value={style.tone ?? ''}
						onChange={(e) =>
							onChange({ ...profile, speech_style: { ...style, tone: e.target.value } })
						}
					/>
				</label>
				{(
					[
						['mannerisms', 'Muletilla'],
						['catchphrases', 'Frase frecuente'],
						['modismos', 'Modismo'],
					] as const
				).map(([key, label]) => {
					const values = Array.isArray(style[key]) ? style[key] : [];
					const draft = drafts[key] ?? '';
					const update = (items: string[]) =>
						onChange({ ...profile, speech_style: { ...style, [key]: items } });
					const add = () => {
						if (!draft.trim() || values.includes(draft.trim())) return;
						update([...values, draft.trim()]);
						setDrafts({ ...drafts, [key]: '' });
					};
					return (
						<div key={key} className='space-y-2'>
							<div className='flex items-end gap-2'>
								<label htmlFor={`${prefix}-${key}`} className='grid flex-1 gap-1.5 text-sm'>
									{label}
									<Input
										id={`${prefix}-${key}`}
										placeholder={
											{
												mannerisms: 'Ej. A ver…',
												catchphrases: 'Ej. ¡Nos vemos en el próximo directo!',
												modismos: 'Ej. De una',
											}[key]
										}
										onKeyDown={(event) => {
											if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
												event.preventDefault();
												add();
											}
										}}
										value={draft}
										onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })}
									/>
								</label>
								<Button
									type='button'
									variant='outline'
									aria-label={`Añadir ${label.toLowerCase()}`}
									disabled={!draft.trim() || values.includes(draft.trim())}
									onClick={add}
								>
									<Plus aria-hidden='true' /> Añadir
								</Button>
							</div>
							<div className='flex flex-wrap gap-2'>
								{values.map((value, index) => (
									<button
										key={value}
										type='button'
										className='flex max-w-full items-center gap-2 rounded-md bg-primary/10 px-3 py-2 text-left text-foreground text-sm hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring'
										aria-label={`Quitar ${value}`}
										onClick={() => update(values.filter((_, i) => i !== index))}
									>
										<span className='break-words [overflow-wrap:anywhere]'>{value}</span>
										<X className='size-4 shrink-0' />
									</button>
								))}
							</div>
						</div>
					);
				})}
			</fieldset>
			<hr className='border-border' />
			<PersonaGuidance profile={profile} onChange={onChange} />
		</div>
	);
}
