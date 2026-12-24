import { SettingsPanel } from '@/components/Settings/SettingsPanel';
import { DashboardShell } from '@/containers/dashboard/DashboardShell';
import { noIndexMetadata } from '@/lib/seo';
import type { Metadata } from 'next';

export const metadata: Metadata = noIndexMetadata;

export default async function SettingsPage({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string }>;
}) {
	const { tab } = await searchParams;

	return (
		<DashboardShell>
			<div
				data-entrance='tabs'
				className='mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col px-4 py-8 md:px-6'
			>
				<SettingsPanel defaultTab={tab} />
			</div>
		</DashboardShell>
	);
}
