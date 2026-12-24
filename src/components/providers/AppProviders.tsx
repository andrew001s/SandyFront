'use client';
import { GlobalAudioPlayer } from '@/components/audio/GlobalAudioPlayer';
import { DashboardTourCard } from '@/components/tour/DashboardTourCard';
import { DASHBOARD_TOUR_STORAGE_KEY, dashboardTourSteps } from '@/components/tour/dashboardTour';
import { MessagesProvider } from '@/context/MessagesContext';
import { StatusProvider } from '@/context/StatusContext';
import { StatusProviderBot } from '@/context/StatusContextBot';
import { SupportPurchaseProvider } from '@/context/SupportPurchaseContext';
import { useUser } from '@clerk/nextjs';
import { useTheme } from 'next-themes';
import { usePathname } from 'next/navigation';
import { NextStep, NextStepProvider, useNextStep } from 'nextstepjs';
import { type ReactNode, useEffect } from 'react';
import { PostHogUserIdentification } from './PostHogUserIdentification';
function CloseTourOnLeave() {
	const pathname = usePathname();
	const { closeNextStep } = useNextStep();
	useEffect(() => {
		if (pathname !== '/avatar') closeNextStep();
	}, [pathname, closeNextStep]);
	return null;
}
export function AppProviders({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const isAppRoute = pathname !== '/';
	const { user } = useUser();
	function finishTour() {
		if (!user?.id) return;
		try {
			window.localStorage.setItem(`${DASHBOARD_TOUR_STORAGE_KEY}:${user.id}`, '1');
		} catch {
			/* No bloquear el cierre si no hay almacenamiento. */
		}
	}
	const { resolvedTheme, theme } = useTheme();
	const activeTheme = resolvedTheme ?? theme ?? 'dark';
	const isLightTheme = activeTheme === 'light';
	if (pathname.startsWith('/overlay/')) {
		return (
			<>
				<PostHogUserIdentification />
				{children}
			</>
		);
	}
	return (
		<SupportPurchaseProvider>
			<PostHogUserIdentification />
			{isAppRoute ? (
				<NextStepProvider>
					<NextStep
						steps={dashboardTourSteps}
						displayArrow={false}
						scrollToTop={false}
						noInViewScroll
						cardTransition={{ duration: 0.15, ease: 'easeOut' }}
						cardComponent={DashboardTourCard}
						shadowRgb={isLightTheme ? '109, 91, 208' : '3, 6, 23'}
						shadowOpacity={isLightTheme ? '0.18' : '0.62'}
						arrowStyle={{
							color: isLightTheme ? '#ffffff' : '#0b1020',
						}}
						onComplete={finishTour}
						onSkip={finishTour}
						disableConsoleLogs
						overlayZIndex={1400}
					>
						<StatusProvider>
							<StatusProviderBot>
								<MessagesProvider key={user?.id}>
									<GlobalAudioPlayer />
									<CloseTourOnLeave />
									{children}
								</MessagesProvider>
							</StatusProviderBot>
						</StatusProvider>
					</NextStep>
				</NextStepProvider>
			) : (
				children
			)}
		</SupportPurchaseProvider>
	);
}
