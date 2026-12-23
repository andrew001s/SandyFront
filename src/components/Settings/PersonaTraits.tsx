import type { TraitLevels } from '@/lib/persona-profile';
import { RotateCcw } from 'lucide-react';
import { useId } from 'react';
import { PersonaSection } from './PersonaSection';
const traits = [
	[
		'sarcasm',
		'Sarcasmo',
		'Habla sin ironía',
		'Usa ironía ocasional',
		'Responde con ironía frecuente',
	],
	[
		'kindness',
		'Amabilidad',
		'Mantiene cierta distancia',
		'Muestra cercanía',
		'Habla con mucho cariño',
	],
	[
		'energy',
		'Energía',
		'Habla con calma',
		'Mantiene un ritmo animado',
		'Se expresa con entusiasmo',
	],
	['humor', 'Humor', 'Mantiene la seriedad', 'Bromea cuando encaja', 'Bromea con frecuencia'],
	[
		'formality',
		'Formalidad',
		'Usa lenguaje coloquial',
		'Combina soltura y cortesía',
		'Usa un registro formal',
	],
	[
		'initiative',
		'Iniciativa',
		'Se limita a responder',
		'A veces propone temas',
		'Propone temas dentro de la conversación',
	],
] as const;
export function PersonaTraits({
	levels: stored,
	onChange,
}: { levels?: TraitLevels; onChange: (levels: TraitLevels) => void }) {
	const id = useId();
	const levels: TraitLevels = {};
	for (const [key] of traits) {
		const level = stored?.[key];
		if (typeof level === 'number' && Number.isInteger(level) && level >= 0 && level <= 100) {
			levels[key] = level;
		}
	}
	return (
		<PersonaSection
			title='Rasgos de personalidad'
			description='Solo se aplican los rasgos que ajustes.'
		>
			<div>
				<div className='mb-2 flex flex-wrap items-center justify-end gap-2 text-muted-foreground text-xs'>
					<button
						type='button'
						className='py-2 text-primary hover:underline disabled:text-muted-foreground'
						disabled={!Object.keys(levels).length}
						onClick={() => onChange({})}
					>
						Restablecer todos
					</button>
				</div>
				<div className='grid @lg:grid-cols-2 gap-5'>
					{traits.map(([key, label, low, mid, high]) => {
						const value = levels[key] ?? 50;
						const description =
							levels[key] === undefined
								? 'Según el perfil'
								: value < 34
									? low
									: value < 67
										? mid
										: high;
						return (
							<div key={key} className='min-w-0'>
								<div className='flex items-center justify-between gap-2 text-sm'>
									<label htmlFor={id + key} className='font-medium'>
										{label}
									</label>
									<span className='ml-auto text-primary tabular-nums'>{levels[key] ?? '—'}</span>
									<button
										type='button'
										aria-label={`Restablecer ${label}`}
										title='Volver al perfil original'
										className='grid size-8 place-items-center rounded-md hover:bg-muted disabled:opacity-40'
										disabled={levels[key] === undefined}
										onClick={() => {
											const next = { ...levels };
											Reflect.deleteProperty(next, key);
											onChange(next);
										}}
									>
										<RotateCcw className='size-4' />
									</button>
								</div>
								<input
									id={id + key}
									type='range'
									min={0}
									max={100}
									value={value}
									aria-valuetext={
										levels[key] === undefined ? description : `${value} · ${description}`
									}
									onChange={(e) => onChange({ ...levels, [key]: e.target.valueAsNumber })}
									className='h-6 w-full cursor-pointer accent-primary'
								/>
								<p className='text-muted-foreground text-xs'>{description}</p>
							</div>
						);
					})}
				</div>
			</div>
		</PersonaSection>
	);
}
