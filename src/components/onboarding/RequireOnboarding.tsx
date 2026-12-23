'use client';

import { StudioIntro } from '@/components/tour/StudioIntro';
import {
	fetchOnboardingCompleted,
	isOnboardingComplete,
	isOnboardingDismissed,
	markOnboardingComplete,
} from '@/lib/onboarding/keys';
import { useAuth } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export function RequireOnboarding({ studio = false }: { studio?: boolean }) {
	const [ready, setReady] = useState<string | null>(null);
	const router = useRouter();
	const { isLoaded, isSignedIn, userId, getToken } = useAuth();

	useEffect(() => {
		if (!isLoaded || !isSignedIn || !userId) {
			return;
		}

		// El localStorage evita el parpadeo mientras responde el backend, pero no
		// decide: quien manda es el ajuste de la cuenta.
		if (isOnboardingComplete(userId) || isOnboardingDismissed(userId)) {
			setReady(userId);
			return;
		}

		let cancelled = false;

		const decidir = async () => {
			let completado: boolean | null;
			try {
				completado = await fetchOnboardingCompleted(await getToken());
			} catch {
				completado = null;
			}
			if (cancelled) {
				return;
			}

			// `null` significa que no se pudo consultar. Mandar al onboarding a
			// alguien que ya lo hizo, solo porque falló una petición, es peor que
			// dejarlo pasar: en la siguiente carga se vuelve a intentar.
			if (completado === null) {
				setReady(userId);
				return;
			}

			if (completado) {
				markOnboardingComplete(userId);
				setReady(userId);
				return;
			}

			router.replace('/onboarding');
		};

		void decidir();

		return () => {
			cancelled = true;
		};
	}, [isLoaded, isSignedIn, router, userId, getToken]);

	return studio && isSignedIn && userId && ready === userId ? (
		<StudioIntro key={userId} userId={userId} />
	) : null;
}
