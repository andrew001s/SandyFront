import { dashboardNavigation } from '@/lib/dashboard-navigation';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ChatWidgetsPage from './page';

vi.mock('@/containers/dashboard/DashboardShell', () => ({
	DashboardShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@clerk/nextjs', () => ({
	useAuth: () => ({ getToken: vi.fn(), isLoaded: false, isSignedIn: false }),
}));

describe('chat widget creator entry point', () => {
	it('shows the creator page and exposes it in dashboard navigation', () => {
		render(<ChatWidgetsPage />);
		expect(screen.getByRole('heading', { name: 'Creador de widgets de chat' })).toBeInTheDocument();
		expect(dashboardNavigation).toContainEqual(expect.objectContaining({ href: '/chat-widgets' }));
	});
});
