import { DashboardShell } from '@/containers/dashboard/DashboardShell';
import { ChatWidgetCreator } from '@/containers/widgets/ChatWidgetCreator';
import { noIndexMetadata } from '@/lib/seo';
import type { Metadata } from 'next';

export const metadata: Metadata = noIndexMetadata;

export default function ChatWidgetsPage() {
	return (
		<DashboardShell>
			<ChatWidgetCreator />
		</DashboardShell>
	);
}
