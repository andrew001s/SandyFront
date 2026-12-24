import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { PersonaProfile } from '@/lib/persona-profile';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PersonaSection } from './PersonaSection';

const field =
	'min-h-16 w-full resize-y rounded-md border border-input bg-background/50 p-3 text-foreground text-sm focus-visible:outline-ring';
export function PersonaGuidance({
	profile,
	onChange,
}: { profile: PersonaProfile; onChange: (profile: PersonaProfile) => void }) {
	const [draft, setDraft] = useState('');
	const [index, setIndex] = useState<number | null>(null);
	const [user, setUser] = useState('');
	const [assistant, setAssistant] = useState('');
	const reset = () => {
		setIndex(null);
		setUser('');
		setAssistant('');
	};
	const examples = Array.isArray(profile.conversation_examples)
		? profile.conversation_examples.filter(
				(e) => typeof e?.user === 'string' && typeof e.assistant === 'string',
			)
		: [];
	const saveExamples = (items: typeof examples) =>
		onChange({ ...profile, conversation_examples: items });
	const submit = () => {
		const pair = { user: user.trim(), assistant: assistant.trim() };
		saveExamples(
			index === null ? [...examples, pair] : examples.map((e, i) => (i === index ? pair : e)),
		);
		reset();
	};
	const rules = Array.isArray(profile.rules)
		? profile.rules.filter((r) => typeof r === 'string' || typeof r?.text === 'string')
		: typeof profile.rules === 'string'
			? [String(profile.rules)]
			: [];
	const saveRules = (rules: typeof profile.rules) => onChange({ ...profile, rules });
	return (
		<>
			<PersonaSection
				title='Instrucciones personalizadas'
				description='Reglas que debe seguir al responder.'
			>
				<div className='space-y-3'>
					{rules.map((rule, i) => {
						const { text, enabled } =
							typeof rule === 'string' ? { text: rule, enabled: true } : rule;
						const change = (content: string, active: boolean) =>
							saveRules(
								rules.map((r, j) =>
									i === j ? (active ? content : { text: content, enabled: false }) : r,
								),
							);
						return (
							<div className='flex items-center gap-2' key={i}>
								<Switch
									aria-label={`Usar instrucción ${i + 1}`}
									checked={enabled}
									onCheckedChange={(active) => change(text, active)}
								/>
								<textarea
									className={field}
									aria-label={`Instrucción ${i + 1}`}
									value={text}
									onChange={(e) => change(e.target.value, enabled)}
								/>
								<Button
									type='button'
									variant='ghost'
									size='icon'
									aria-label={`Eliminar instrucción ${i + 1}`}
									onClick={() => saveRules(rules.filter((_, j) => i !== j))}
								>
									<Trash2 />
								</Button>
							</div>
						);
					})}
					<textarea
						className={field}
						aria-label='Nueva instrucción'
						placeholder='Ej. Evita terminar cada respuesta con una pregunta.'
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
					/>
					<Button
						type='button'
						variant='outline'
						disabled={!draft.trim()}
						onClick={() => {
							saveRules([...rules, draft.trim()]);
							setDraft('');
						}}
					>
						<Plus />
						Añadir instrucción
					</Button>
				</div>
			</PersonaSection>
			<PersonaSection
				title='Ejemplos de conversación'
				description='Estos diálogos sirven de guía y no se guardan como recuerdos.'
			>
				<div className='space-y-3'>
					{examples.map((example, i) => (
						<div key={i} className='space-y-1 rounded-lg border p-3 text-sm'>
							<p className='break-words text-muted-foreground'>{example.user}</p>
							<p className='break-words'>{example.assistant}</p>
							<Button
								type='button'
								variant='ghost'
								aria-label={`Editar ejemplo ${i + 1}`}
								onClick={() => {
									setIndex(i);
									setUser(example.user);
									setAssistant(example.assistant);
								}}
							>
								Editar
							</Button>
							<Button
								type='button'
								variant='ghost'
								aria-label={`Eliminar ejemplo ${i + 1}`}
								onClick={() => {
									saveExamples(examples.filter((_, j) => i !== j));
									if (index === i) reset();
									else if (index !== null && index > i) setIndex(index - 1);
								}}
							>
								Eliminar
							</Button>
						</div>
					))}
					<label className='block text-sm'>
						Mensaje del usuario
						<textarea className={field} value={user} onChange={(e) => setUser(e.target.value)} />
					</label>
					<label className='block text-sm'>
						Respuesta del personaje
						<textarea
							className={field}
							value={assistant}
							onChange={(e) => setAssistant(e.target.value)}
						/>
					</label>
					<Button
						type='button'
						variant='outline'
						disabled={!user.trim() || !assistant.trim()}
						onClick={submit}
					>
						{index === null ? 'Añadir ejemplo' : 'Guardar ejemplo'}
					</Button>
					{index !== null && (
						<Button type='button' variant='ghost' onClick={reset}>
							Cancelar
						</Button>
					)}
				</div>
			</PersonaSection>
		</>
	);
}
