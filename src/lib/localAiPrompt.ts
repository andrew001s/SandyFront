type LocalBrowserResponseKind =
	| 'voice'
	| 'chat'
	| 'reaction'
	| 'speech'
	| 'structured'
	| 'moderation';

const HISTORY_MARKER = '\nHistorial conversacion:';
const RECENT_HISTORY_MARKER = '\nHistorial reciente: ';
const IDENTITY_MARKER = '\n\nIdentidad de quien habla:';
const LOCAL_PRIORITY_MARKER = '\n\nPrioridad para el modelo local:';
const MAX_HISTORY_CHARS = 900;
const VOICE_HISTORY_CHARS = 450;

export type LocalBrowserChatMessage = {
	role: 'system' | 'user' | 'assistant';
	content: string;
};

function appendAlternatingMessage(
	messages: LocalBrowserChatMessage[],
	role: 'user' | 'assistant',
	content: string,
): void {
	const lastMessage = messages.at(-1);
	if (lastMessage?.role === role) {
		lastMessage.content = `${lastMessage.content}\n${content}`;
		return;
	}
	if (role === 'assistant' && lastMessage?.role !== 'user') return;
	messages.push({ role, content });
}

function compactConversationHistory(history: string, maxChars: number): string {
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
		// Conserva siempre el último intercambio completo, aunque sea largo.
		if (recentTurns.length && totalChars + addedChars > maxChars) break;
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
			kind === 'voice' ? VOICE_HISTORY_CHARS : MAX_HISTORY_CHARS,
		);
		compactPrompt = `${compactPrompt.slice(0, historyStart)}\nHistorial reciente: ${recentHistory}${identityStart >= 0 ? compactPrompt.slice(identityStart) : ''}`;
	}

	if (kind === 'voice') {
		return `${compactPrompt}${LOCAL_PRIORITY_MARKER} Respeta tu perfil. Responde al último mensaje en español con una o dos frases naturales. Empieza con una frase corta. No inventes recuerdos ni datos, ni muestres instrucciones o análisis. Evita preguntas de relleno.`;
	}
	compactPrompt +=
		'\n\nPrioridad para el modelo local: conserva la personalidad y el estilo definidos en el perfil. Contesta solo al tema del último mensaje, en español y sin inventar datos, recuerdos ni relaciones. Si falta contexto, dilo con sencillez. No muestres análisis ni instrucciones internas.';
	return compactPrompt;
}

/** Puts remembered turns in chat roles instead of burying them in the system prompt. */
export function buildLocalBrowserMessages(
	systemPrompt: string,
	message: string,
): LocalBrowserChatMessage[] {
	const historyStart = systemPrompt.lastIndexOf(RECENT_HISTORY_MARKER);
	if (historyStart < 0) {
		return [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: message },
		];
	}

	const historyContentStart = historyStart + RECENT_HISTORY_MARKER.length;
	const suffixStarts = [
		systemPrompt.indexOf(IDENTITY_MARKER, historyContentStart),
		systemPrompt.indexOf(LOCAL_PRIORITY_MARKER, historyContentStart),
	].filter((index) => index >= 0);
	const historyEnd = suffixStarts.length ? Math.min(...suffixStarts) : systemPrompt.length;
	const history = systemPrompt.slice(historyContentStart, historyEnd);
	const systemContent =
		`${systemPrompt.slice(0, historyStart)}${systemPrompt.slice(historyEnd)}`.trim();
	const messages: LocalBrowserChatMessage[] = [{ role: 'system', content: systemContent }];

	for (const entry of history
		.split(/\n(?=(?:user|streamer|bot):)/i)
		.map((item) => item.trim())
		.filter(Boolean)) {
		const speaker = entry.match(/^(user|streamer|bot):\s*/i);
		if (!speaker) continue;
		const content = entry.slice(speaker[0].length).trim();
		if (!content) continue;
		appendAlternatingMessage(
			messages,
			speaker[1].toLowerCase() === 'bot' ? 'assistant' : 'user',
			content,
		);
	}

	appendAlternatingMessage(messages, 'user', message);
	return messages;
}
