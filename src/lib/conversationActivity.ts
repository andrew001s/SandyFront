import type { Autonomy } from './autonomy';
const sessions = new Set<Autonomy>();
export function watchActivity(session: Autonomy) {
	sessions.add(session);
	return () => {
		sessions.delete(session);
	};
}
export function beginConversation() {
	const releases = Array.from(sessions, (s) => s.busy());
	return () => {
		for (const release of releases) release();
	};
}

export function streamActivity(type: string) {
	if (type === 'speech' || type === 'avatar_trigger' || type === 'microphone')
		for (const session of sessions) session.activity();
}
