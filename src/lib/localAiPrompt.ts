type LocalBrowserResponseKind =
	| 'voice'
	| 'chat'
	| 'reaction'
	| 'speech'
	| 'structured'
	| 'moderation';

const HISTORY_MARKER = '\nHistorial conversacion:';
const IDENTITY_MARKER = '\n\nIdentidad de quien habla:';
const MAX_HISTORY_CHARS = 900;

function compactConversationHistory(history: string): string {
	const entries = history
		.trim()
		.split(/\n(?=(?:user|streamer|bot):)/i)
		.map((entry) => entry.trim())
		.filter(Boolean);
	if (!entries.length) return '';

	const turns: string[] = [];
	for (let index = 0; index < entries.length; index++) {
		const entry = entries[index];
		if (/^(?:user|streamer):/i.test(entry) && /^bot:/i.test(entries[index + 1] ?? '')) {
			turns.push(`${entry}\n${entries[index + 1]}`);
			index++;
		} else {
			turns.push(entry);
		}
	}

	const recentTurns: string[] = [];
	let totalChars = 0;
	for (let index = turns.length - 1; index >= 0; index--) {
		const turn = turns[index];
		const addedChars = turn.length + (recentTurns.length ? 1 : 0);
		if (recentTurns.length && totalChars + addedChars > MAX_HISTORY_CHARS) break;
		recentTurns.unshift(turn);
		totalChars += addedChars;
	}
	return recentTurns.join('\n');
}

/** Reduce contexto variable para el modelo de navegador sin recortar el perfil. */
export function buildLocalBrowserPrompt(
	systemPrompt: string,
	kind: LocalBrowserResponseKind = 'chat',
): string {
	const prompt = systemPrompt.trim();
	if (!prompt) {
		throw new Error('SandyCore no entregó las instrucciones necesarias para el modelo local.');
	}

	if (kind === 'structured' || kind === 'moderation') return prompt;

	let compactPrompt = prompt;
	const historyStart = compactPrompt.lastIndexOf(HISTORY_MARKER);
	if (historyStart >= 0) {
		const historyContentStart = historyStart + HISTORY_MARKER.length;
		const identityStart = compactPrompt.indexOf(IDENTITY_MARKER, historyContentStart);
		const historyEnd = identityStart >= 0 ? identityStart : compactPrompt.length;
		const recentHistory = compactConversationHistory(
			compactPrompt.slice(historyContentStart, historyEnd),
		);
		compactPrompt = `${compactPrompt.slice(0, historyStart)}\nHistorial reciente: ${recentHistory}${identityStart >= 0 ? compactPrompt.slice(identityStart) : ''}`;
	}

	compactPrompt +=
		'\n\nPrioridad para el modelo local: conserva la personalidad y el estilo definidos en el perfil. Contesta solo al tema del último mensaje, en español y sin inventar datos, recuerdos ni relaciones. Si falta contexto, dilo con sencillez. No muestres análisis ni instrucciones internas.';
	if (kind === 'voice') {
		compactPrompt +=
			' Para esta respuesta hablada, usa una o dos frases breves y naturales. Evita preguntas de relleno como «¿cómo te sientes?» salvo que te pregunten por emociones.';
	}
	return compactPrompt;
}
