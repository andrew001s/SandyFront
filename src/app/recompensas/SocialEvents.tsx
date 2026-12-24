import { type SocialSettings, getSettings, saveSettings } from '@/api/settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ChevronDown, Heart, Share2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SocialPreview } from './SocialPreview';

const defaults: SocialSettings = {
	follow: { enabled: true, cooldown: 10, prompt: '' },
	share: { enabled: true, cooldown: 15, prompt: '' },
	like: { enabled: true, cooldown: 60, milestone: 1000, prompt: '' },
};
const cards = [
	{ key: 'follow', title: 'Nuevos seguidores', Icon: UserPlus },
	{ key: 'like', title: 'Likes', Icon: Heart },
	{ key: 'share', title: 'Compartidos', Icon: Share2 },
] as const;

export function SocialEvents() {
	const [open, setOpen] = useState<string | null>(null);
	const [saving, setSaving] = useState(false);
	const [notice, setNotice] = useState('');
	const [rules, setRules] = useState<SocialSettings | null>(null);
	const [loadError, setLoadError] = useState(false);
	useEffect(() => {
		let active = true;
		getSettings()
			.then(({ settings }) => {
				if (!settings?.tiktok_social) throw new Error('Sin configuración');
				if (active) setRules(settings.tiktok_social);
			})
			.catch(() => {
				if (active) setLoadError(true);
			});
		return () => {
			active = false;
		};
	}, []);
	if (loadError)
		return (
			<p role='alert'>
				No se pudieron cargar los eventos sociales. Recarga la página para intentarlo de nuevo.
			</p>
		);
	if (!rules) return <output>Cargando eventos sociales…</output>;
	return (
		<form
			onInvalidCapture={(event) => {
				const field = event.target as HTMLInputElement;
				const key = field.closest('section')?.dataset.event;
				if (key) setOpen(key);
				setNotice('Revisa los valores indicados antes de guardar.');
			}}
			onSubmit={async (event) => {
				event.preventDefault();
				if (saving) return;
				setSaving(true);
				setNotice('');
				try {
					await saveSettings({ tiktok_social: rules });
					setNotice('Eventos sociales guardados');
				} catch {
					setNotice('No se pudo guardar. Tus cambios siguen aquí.');
				} finally {
					setSaving(false);
				}
			}}
		>
			<fieldset disabled={saving} className='min-w-0 space-y-3'>
				{cards.map(({ key, title, Icon }) => {
					const rule = rules[key];
					function change(patch: Partial<SocialSettings['like']>) {
						setNotice('');
						setRules((current) => current && { ...current, [key]: { ...current[key], ...patch } });
					}
					const variables = key === 'like' ? ['{likes}', '{siguiente_meta}'] : ['{usuario}'];
					const minimum = key === 'like' ? 10 : 5;
					const expanded = open === key;
					return (
						<section
							data-event={key}
							key={key}
							className='rounded-2xl border border-border bg-card px-4 sm:px-6'
						>
							<div className='flex items-center gap-4'>
								<button
									type='button'
									className='flex min-w-0 flex-1 items-center gap-3 py-5 text-left font-semibold text-sm'
									aria-expanded={expanded}
									aria-controls={`event-${key}`}
									onClick={() => setOpen(expanded ? null : key)}
								>
									<Icon className='size-5 shrink-0 text-primary' />
									{title}
									<span
										aria-hidden='true'
										className='ml-auto hidden font-normal text-muted-foreground text-xs sm:inline'
									>
										{key === 'like'
											? `Cada ${rules.like.milestone.toLocaleString('es-ES')} likes · `
											: ''}
										{rule.cooldown} s
									</span>
									<ChevronDown
										className={`ml-auto size-4 text-muted-foreground motion-safe:transition-transform motion-safe:duration-300 sm:ml-0 ${expanded ? 'rotate-180' : ''}`}
									/>
								</button>
								<Switch
									aria-label={title}
									checked={rule.enabled}
									onCheckedChange={(enabled) => change({ enabled })}
								/>
							</div>
							<div
								id={`event-${key}`}
								inert={!expanded}
								className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-out ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
							>
								<div className='min-h-0 overflow-hidden'>
									<div className='space-y-5 border-t py-5'>
										<div className='grid gap-4 sm:grid-cols-2'>
											<label htmlFor={`cooldown-${key}`} className='space-y-2 text-sm'>
												Tiempo entre reacciones (s)
												<Input
													id={`cooldown-${key}`}
													aria-label={`Espera de ${title} en segundos`}
													type='number'
													min={minimum}
													max={600}
													required
													value={rule.cooldown || ''}
													onChange={(e) => change({ cooldown: Number(e.target.value) })}
												/>
												<span className='text-muted-foreground text-xs'>
													De {minimum} a 600 segundos
												</span>
											</label>
											{key === 'like' && (
												<label htmlFor='like-milestone' className='space-y-2 text-sm'>
													Reaccionar cada
													<Input
														id='like-milestone'
														aria-label='Hito de likes'
														type='number'
														min={100}
														max={100000}
														required
														value={rules.like.milestone || ''}
														onChange={(e) => change({ milestone: Number(e.target.value) })}
													/>
													<span className='text-muted-foreground text-xs'>
														De 100 a 100.000 likes
													</span>
												</label>
											)}
										</div>
										<div className='space-y-2'>
											<label className='text-sm' htmlFor={`prompt-${key}`}>
												Instrucciones personalizadas
											</label>
											<textarea
												id={`prompt-${key}`}
												aria-label={`Instrucciones de ${title}`}
												value={rule.prompt}
												onChange={(e) => change({ prompt: e.target.value })}
												rows={3}
												maxLength={2000}
												placeholder='Deja este campo vacío para usar la reacción automática.'
												className='block w-full resize-y rounded-lg border border-input bg-background p-3 text-sm focus-visible:outline-primary'
											/>
											<div className='flex flex-wrap items-center gap-2 text-muted-foreground text-xs'>
												Insertar
												{variables.map((variable) => (
													<button
														key={variable}
														type='button'
														className='rounded-md border px-2 py-1 font-mono text-primary hover:bg-muted'
														onClick={() => {
															const input = document.getElementById(
																`prompt-${key}`,
															) as HTMLTextAreaElement;
															const start = input.selectionStart;
															const next =
																rule.prompt.slice(0, start) +
																variable +
																rule.prompt.slice(input.selectionEnd);
															if (next.length > 2000) return;
															change({ prompt: next });
															input.focus();
															requestAnimationFrame(() =>
																input.setSelectionRange(
																	start + variable.length,
																	start + variable.length,
																),
															);
														}}
													>
														{variable}
													</button>
												))}
												<span className='ml-auto tabular-nums'>{rule.prompt.length}/2000</span>
											</div>
										</div>
										<SocialPreview kind={key} rules={rules} />
									</div>
								</div>
							</div>
						</section>
					);
				})}
				<div className='flex flex-wrap items-center justify-end gap-3 pt-3'>
					<Button
						type='button'
						variant='ghost'
						className='mr-auto'
						onClick={() => {
							setRules(defaults);
							setNotice('Guarda para aplicar los valores predeterminados.');
						}}
					>
						Restablecer valores
					</Button>
					<output className='text-muted-foreground text-sm'>{notice}</output>
					<Button type='submit'>{saving ? 'Guardando…' : 'Guardar cambios'}</Button>
				</div>
			</fieldset>
		</form>
	);
}
