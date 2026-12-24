import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Features } from './Features';
import { Hero } from './Hero';
import { Marquee } from './Marquee';
const motionPrefs = vi.hoisted(() => ({ reduced: false }));
vi.mock('motion/react', async (importOriginal) => ({
	...(await importOriginal<typeof import('motion/react')>()),
	useReducedMotion: () => motionPrefs.reduced,
	useInView: () => true,
}));
vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ isSignedIn: false }) }));
vi.mock('./AuthAction', () => ({
	AuthAction: ({ children }: { children: React.ReactNode }) => (
		<button type='button'>{children}</button>
	),
}));
vi.mock('./Reveal', () => ({
	Reveal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('./StarField', () => ({ StarField: () => null, MoonGlow: () => null }));

it('26 Hero incluye TikTok y estado beta', async () => {
	render(<Hero />);
	expect(screen.getByText('TikTok LIVE · Beta')).toBeInTheDocument();
	expect(screen.getByText(/Twitch, Kick, YouTube y TikTok LIVE/)).toBeInTheDocument();
});

it('27 canales diferencia usuario público de OAuth', async () => {
	render(
		<>
			<Features />
			<Marquee />
		</>,
	);
	expect(screen.getByText('TikTok LIVE')).toBeInTheDocument();
	expect(screen.getByText('@usuario')).toBeInTheDocument();
	expect(screen.getAllByText('OAuth')).toHaveLength(3);
	expect(screen.getAllByText('TikTok LIVE · Beta').length).toBeGreaterThan(0);
});

import { TikTokLive } from './TikTokLive';

it('28 sección dedicada', async () => {
	render(<TikTokLive />);
	expect(
		screen.getByRole('region', { name: /Tu VTuber también vive en TikTok/ }),
	).toHaveTextContent('TikTok LIVE · Beta');
});

it('29 eventos y multistream', async () => {
	render(<TikTokLive />);
	for (const phrase of [
		'IA y voz',
		'Twitch',
		'Regalos y combos',
		'likes',
		'seguidores',
		'suscripciones',
		'compartidos',
		'vuelve a conectarse',
	])
		expect(screen.getByRole('region')).toHaveTextContent(phrase);
});

it('30 ilustración nueva', async () => {
	render(<TikTokLive />);
	expect(screen.getByRole('img', { name: /Sandy abre un regalo/ }).getAttribute('src')).toContain(
		'sandy-tiktok.webp',
	);
});

it('31 demostración vertical con regalo y reacción', async () => {
	render(<TikTokLive />);
	const demo = screen.getByRole('figure', { name: 'Simulación de TikTok LIVE' });
	expect(demo).toHaveTextContent(/Luna envió 5 rosas.*Gracias por las rosas/);
	const before = screen.getByRole('img');
	fireEvent.click(screen.getByRole('button', { name: 'Repetir demo' }));
	expect(screen.getByRole('img')).not.toBe(before);
});

import { Faq } from './Faq';
import { HowItWorks } from './HowItWorks';

it('32 separa OAuth de TikTok', async () => {
	render(<HowItWorks />);
	expect(screen.getByText(/TikTok LIVE/)).toHaveTextContent(/usuario público/);
});

it('33 FAQ explica cómo vincular sin transmitir', async () => {
	render(<Faq />);
	fireEvent.click(screen.getByText('¿Cómo vinculo TikTok LIVE con Sandy Studio?'));
	expect(screen.getByText(/No necesitas contraseña ni estar en directo/)).toBeVisible();
});

import LandingPage, { metadata } from '@/app/page';
vi.mock('./Landing', () => ({ Landing: () => null }));

it('34 SEO y redes', async () => {
	for (const entry of [metadata, metadata.openGraph, metadata.twitter]) {
		expect(String(entry?.title)).toContain('TikTok LIVE');
		expect(entry?.description).toContain('TikTok LIVE');
	}
});

it('35 datos estructurados y FAQ pública', async () => {
	const { container } = render(<LandingPage />);
	const graph = JSON.parse(container.querySelector('script')?.textContent || '{}')['@graph'];
	expect(
		graph.find((item: { featureList?: string[] }) => item.featureList).featureList.join(' '),
	).toContain('TikTok LIVE');
	expect(graph.find((item: { mainEntity?: unknown }) => item.mainEntity).mainEntity).toContainEqual(
		expect.objectContaining({ name: '¿Cómo vinculo TikTok LIVE con Sandy Studio?' }),
	);
});

it('36 movimiento reducido muestra toda la escena sin animación', async () => {
	motionPrefs.reduced = true;
	try {
		render(<TikTokLive />);
		expect(screen.queryByText('Repetir demo')).toBeNull();
		expect(screen.getByRole('figure')).toHaveTextContent('Gracias por las rosas');
	} finally {
		motionPrefs.reduced = false;
	}
});
