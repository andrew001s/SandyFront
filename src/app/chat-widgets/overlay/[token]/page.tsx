import { PublicChatWidgetOverlay } from '@/containers/widgets/PublicChatWidgetOverlay';
import { noIndexMetadata } from '@/lib/seo';
import type { Metadata } from 'next';

export const metadata: Metadata = noIndexMetadata;

export default async function PublicChatWidgetPage({
	params,
}: { params: Promise<{ token: string }> }) {
	const { token } = await params;
	return <PublicChatWidgetOverlay accessToken={token} />;
}
