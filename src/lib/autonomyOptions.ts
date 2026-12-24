export const defaults = {
	silence: 90,
	interval: 5,
	limit: 1,
	initiative: true,
	idle: true,
	history: true,
	pending: true,
	new_topics: true,
	events: false,
	triggers: [] as string[],
};
export type Preferences = typeof defaults;
export function preferences(stored?: Partial<Preferences>): Preferences {
	return { ...defaults, ...stored, triggers: [...(stored?.triggers ?? [])] };
}
