export type LivlivExpression = { id: string; label: string };

let expressions: LivlivExpression[] = [];
const listeners = new Set<(items: LivlivExpression[]) => void>();

export function setLivlivExpressions(items: LivlivExpression[]): void {
	expressions = items;
	for (const listener of listeners) listener(expressions);
}

export function getLivlivExpressions(): LivlivExpression[] {
	return expressions;
}

export function subscribeLivlivExpressions(
	listener: (items: LivlivExpression[]) => void,
): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
