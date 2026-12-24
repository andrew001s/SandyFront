'use client';
import { NewsModal } from '@/components/modals/NewsModal';
import { studioEntry } from '@/lib/onboarding/keys';
import { useNextStep } from 'nextstepjs';
import { useEffect, useRef, useState } from 'react';
import { DASHBOARD_TOUR_STORAGE_KEY } from './dashboardTour';

export function StudioIntro({ userId }: { userId: string }) {
	const { startNextStep, isNextStepVisible } = useNextStep();
	const [ready, setReady] = useState(false);
	const [entry] = useState(() => studioEntry(userId));
	const started = useRef(false);
	useEffect(() => {
		if (entry.first) sessionStorage.removeItem(`sandy:first-entry:${userId}`);
	}, [entry.first, userId]);
	useEffect(() => {
		if (isNextStepVisible) started.current = true;
		if (!ready || started.current) return;
		try {
			if (localStorage.getItem(`${DASHBOARD_TOUR_STORAGE_KEY}:${userId}`) === '1') return;
		} catch {
			/* Solo se evita repetirlo durante este montaje. */
		}
		const observer = new MutationObserver(check);
		function check() {
			if (started.current || !document.getElementById('studio-tour-header')) return;
			observer.disconnect();
			started.current = true;
			startNextStep(entry.avatarOnly ? 'avatar-tour' : 'dashboard-tour');
		}
		observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['id'] });
		check();
		return () => observer.disconnect();
	}, [ready, isNextStepVisible, startNextStep, userId, entry.avatarOnly]);
	return (
		<NewsModal
			skipAutomatic={entry.first || isNextStepVisible}
			blocked={isNextStepVisible}
			onReadyChange={setReady}
		/>
	);
}
