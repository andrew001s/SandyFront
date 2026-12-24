/** Removes model-only reaction annotations before text reaches voice or captions. */
export function cleanSpeechText(text: string): string {
	return (
		text
			.replace(/\[\[[\s\S]*?(?:\]\]|$)/g, '')
			.replace(/\[\s*REACTION\s*:[\s\S]*?(?:\]|$)/gi, '')
			// A streaming boundary can leave only the final word and closing brackets.
			.replace(/\b[\p{L}_-]{2,32}\]\](?=\s|[.,!?;:]|$)/gu, '')
			.replace(/\s+/g, ' ')
			.trim()
	);
}
