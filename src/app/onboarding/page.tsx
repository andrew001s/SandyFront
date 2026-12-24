import { OnboardingFlow } from '@/components/onboarding/OnboardingFlow';

export default async function OnboardingPage({
	searchParams,
}: {
	searchParams: Promise<{ preview?: string | string[] }>;
}) {
	const preview = process.env.NODE_ENV === 'development' && (await searchParams).preview === 'true';
	return <OnboardingFlow preview={preview} />;
}
