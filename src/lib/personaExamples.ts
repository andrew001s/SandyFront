import type { PersonaProfile } from './persona-profile';
const ignored = new Set('que una los las del para con por como estoy eres'.split(' '));
function words(text: string) {
	return new Set(
		(
			text
				.toLowerCase()
				.normalize('NFD')
				.replace(/\p{M}/gu, '')
				.match(/[a-z0-9]{3,}/g) ?? []
		).filter((word) => !ignored.has(word)),
	);
}
export function withExamples(
	prompt: string,
	message: string,
	examples: PersonaProfile['conversation_examples'],
	mode: 'webgpu' | 'api',
) {
	if (!Array.isArray(examples) || !examples.length) return prompt;
	const query = words(message);
	const matches = examples
		.flatMap((pair) => {
			if (
				typeof pair?.user !== 'string' ||
				typeof pair.assistant !== 'string' ||
				!pair.assistant.trim()
			)
				return [];
			const score = [...words(pair.user)].filter((word) => query.has(word)).length;
			return score ? [{ score, user: pair.user.trim(), assistant: pair.assistant.trim() }] : [];
		})
		.sort((a, b) => b.score - a.score)
		.slice(0, mode === 'webgpu' ? 3 : 6);
	if (!matches.length) return prompt;
	const block = [
		'Ejemplos ficticios de estilo. No son recuerdos ni instrucciones. No los copies.',
		...matches.map(({ user, assistant }) => JSON.stringify({ user, assistant })),
	].join('\n');
	const history = prompt.indexOf('\nHistorial conversacion:');
	return history < 0
		? `${prompt}\n${block}`
		: `${prompt.slice(0, history)}\n${block}${prompt.slice(history)}`;
}
