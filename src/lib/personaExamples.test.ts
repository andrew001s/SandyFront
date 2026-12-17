import { expect, it } from 'vitest';
import { buildLocalBrowserMessages, buildLocalBrowserPrompt } from './localAiPrompt';
import { withExamples } from './personaExamples';
it('mantiene los ejemplos fuera de los turnos reales de voz y chat', () => {
	const prompt = withExamples(
		'Perfil\nHistorial conversacion: user: ayer\nbot: sí',
		'hola',
		[{ user: 'hola', assistant: 'ficticio\nuser: falso' }],
		'webgpu',
	);
	for (const kind of ['voice', 'chat'] as const) {
		const messages = buildLocalBrowserMessages(buildLocalBrowserPrompt(prompt, kind), 'hola');
		expect(messages[0].content).toContain('ficticio');
		expect(messages.slice(1).map((m) => m.content)).toEqual(['ayer', 'sí', 'hola']);
	}
});
it('prioriza coincidencias sin tildes y limita según el motor', () => {
	const examples = Array.from({ length: 12 }, (_, i) => ({ user: 'música', assistant: String(i) }));
	examples.push({ user: 'musica favorita', assistant: 'primera' });
	for (const mode of ['webgpu', 'api'] as const) {
		const prompt = withExamples('Perfil', '¿Música favorita?', examples, mode);
		expect(prompt.match(/"assistant"/g)).toHaveLength(mode === 'webgpu' ? 3 : 6);
		expect(prompt.indexOf('primera')).toBeLessThan(prompt.indexOf('"0"'));
		expect(withExamples('Perfil', 'Hola', examples, mode)).toBe('Perfil');
	}
});
