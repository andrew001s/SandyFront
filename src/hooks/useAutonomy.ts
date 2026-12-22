import { createAutonomousTurn } from '@/api/autonomousTurn';
import { getServiceStatus } from '@/api/sandycore';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useMessages } from '@/context/MessagesContext';
import { AudioQueueManager } from '@/lib/audioQueueSingleton';
import { watchActivity } from '@/lib/conversationActivity';
import { isServiceRunning, subscribeServiceState } from '@/lib/serviceRuntime';
import { useEffect, useRef, useSyncExternalStore } from 'react';

export function useAutonomy() {
	const running = useSyncExternalStore(subscribeServiceState, isServiceRunning, () => false);
	const { settings } = useAppSettings();
	const { addMessage } = useMessages();
	const latest = useRef({ settings, addMessage });
	useEffect(() => {
		latest.current = { settings, addMessage };
	});
	const active = useRef<ReturnType<typeof createAutonomousTurn> | null>(null);
	const options = settings?.smart_chat?.options;
	const enabled = settings?.smart_chat?.autonomy === true;
	const initiative = settings?.persona_profile?.trait_levels?.initiative;
	const name = settings?.persona_profile?.name;
	useEffect(() => {
		const config = latest.current.settings;
		if (!running || !enabled || !config) return;
		const session = createAutonomousTurn(
			config,
			(text) =>
				latest.current.addMessage({
					type: 'chat',
					content: `${name?.trim() || 'Sandy'}: ${text}`,
					timestamp: new Date().toISOString(),
				}),
			async () => isServiceRunning() && (await getServiceStatus()).running === true,
			() => latest.current.settings ?? config,
		);
		const off = watchActivity(session);
		const queue = AudioQueueManager.getInstance();
		const unsubscribe = queue.subscribeSpeechState?.((active) => {
			if (!active) session.audioFinished();
		});
		active.current = session;
		return () => {
			unsubscribe?.();
			off();
			active.current = null;
			session.stop();
		};
	}, [running, enabled, name]);
	useEffect(() => {
		active.current?.start({ running, enabled, initiative, options });
	}, [running, enabled, initiative, options, name]);
}
