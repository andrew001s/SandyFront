import type { SettingsPayload } from '@/api/settings';
import { Switch } from '@/components/ui/switch';
import { type Preferences, preferences } from '@/lib/autonomyOptions';
export type Smart = NonNullable<SettingsPayload['smart_chat']>;
type Props = { value?: Smart; update: (next: Smart) => void };
export function AutonomyControls({ value = {}, update }: Props) {
	const options = preferences(value.options);
	const change = (patch: Partial<Preferences>) =>
		update({ ...value, options: { ...options, ...patch } });
	const ranges = [
		['silence', 'Silencio mínimo', 15, 600, ' s'],
		['interval', 'Espera entre intervenciones', 1, 30, ' min'],
		['limit', 'Intervenciones sin respuesta', 1, 3, ''],
	] as const;
	return (
		<section className='space-y-4 rounded-xl border border-border/70 bg-background/50 p-4'>
			<div className='flex items-start justify-between gap-4'>
				<div>
					<h3 className='font-medium text-sm'>Conversaciones autónomas</h3>
					<p className='mt-1 text-muted-foreground text-xs leading-relaxed'>
						Sandy puede iniciar una conversación durante una pausa. Si hablas, te cede el turno.
					</p>
				</div>
				<Switch
					aria-label='Conversaciones autónomas'
					checked={value.autonomy ?? false}
					onCheckedChange={(autonomy) => update({ ...value, autonomy })}
				/>
			</div>
			{value.autonomy && (
				<>
					<div className='space-y-4 border-border border-t pt-4'>
						<h4 className='font-semibold text-sm'>Tiempos</h4>
						<div className='grid @xl:grid-cols-3 gap-4'>
							{ranges.map(([key, label, min, max, unit]) => (
								<label className='grid gap-2 text-xs' key={key}>
									<span className='flex items-end justify-between gap-2'>
										{label}
										<span className='shrink-0 text-primary tabular-nums'>
											{options[key]}
											{unit}
										</span>
									</span>
									<input
										aria-label={label}
										type='range'
										min={min}
										max={max}
										value={options[key]}
										aria-valuetext={options[key] + unit}
										onChange={(e) => change({ [key]: e.target.valueAsNumber })}
										className='h-5 w-full min-w-0 cursor-pointer accent-primary'
									/>
								</label>
							))}
						</div>
						<div className='flex items-center justify-between gap-3 text-sm'>
							Respetar iniciativa del personaje
							<Switch
								aria-label='Respetar iniciativa del personaje'
								checked={options.initiative}
								onCheckedChange={(initiative) => change({ initiative })}
							/>
						</div>
					</div>
					<fieldset className='border-border border-t pt-3'>
						<legend className='pr-3 font-semibold text-sm'>Motivos para conversar</legend>
						<div className='grid @lg:grid-cols-2 gap-x-6 gap-y-3'>
							{(
								[
									['idle', 'Silencio del directo'],
									['history', 'Conversaciones anteriores'],
									['pending', 'Temas pendientes'],
									['new_topics', 'Nuevos temas'],
								] as const
							).map(([key, label]) => (
								<div className='flex items-center justify-between gap-2 text-sm' key={key}>
									{label}
									<Switch
										aria-label={label}
										checked={options[key]}
										onCheckedChange={(enabled) => change({ [key]: enabled })}
									/>
								</div>
							))}
						</div>
					</fieldset>
					<button
						type='button'
						className='text-primary text-sm hover:underline'
						onClick={() => update({ ...value, options: preferences() })}
					>
						Restablecer valores
					</button>
				</>
			)}
		</section>
	);
}
