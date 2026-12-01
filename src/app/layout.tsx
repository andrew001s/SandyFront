import { esES } from '@clerk/localizations';
import { ClerkProvider } from '@clerk/nextjs';
import type { Metadata, Viewport } from 'next';
import {
	Atkinson_Hyperlegible,
	Bricolage_Grotesque,
	Geist,
	Geist_Mono,
	Unbounded,
} from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import { AppProviders } from '@/components/providers/AppProviders';
import { AppClarityProvider } from '@/components/providers/ClarityProvider';
import { AppRollbarProvider } from '@/components/providers/RollbarProvider';
import { Footer } from '@/components/ui/footer';
import { metadataBase, sharedDescription, sharedOpenGraphImage, sharedSiteName } from '@/lib/seo';
import { ThemeProvider } from 'next-themes';
import { Toaster } from 'sonner';

const fontDisplay = Bricolage_Grotesque({
	variable: '--font-display',
	subsets: ['latin'],
});

const fontSans = Atkinson_Hyperlegible({
	weight: ['400', '700'],
	variable: '--font-sans',
	subsets: ['latin'],
});

const fontMono = Geist_Mono({
	variable: '--font-mono',
	subsets: ['latin'],
});

const geistSans = Geist({
	variable: '--font-geist-sans',
	subsets: ['latin'],
});

const geistMono = Geist_Mono({
	variable: '--font-geist-mono',
	subsets: ['latin'],
});

const unbounded = Unbounded({
	variable: '--font-unbounded',
	subsets: ['latin'],
});

export const viewport: Viewport = {
	themeColor: '#8B5CF6',
	colorScheme: 'light dark',
};

export const metadata: Metadata = {
	metadataBase,
	title: {
		default: sharedSiteName,
		template: `%s | ${sharedSiteName}`,
	},
	description: sharedDescription,
	applicationName: sharedSiteName,
	manifest: '/manifest.webmanifest',
	alternates: {
		canonical: '/',
	},
	openGraph: {
		type: 'website',
		siteName: sharedSiteName,
		title: sharedSiteName,
		description: sharedDescription,
		url: '/',
		locale: 'es_ES',
		images: [
			{
				url: sharedOpenGraphImage,
				width: 1200,
				height: 630,
				alt: 'Sandy Studio',
			},
		],
	},
	twitter: {
		card: 'summary_large_image',
		title: sharedSiteName,
		description: sharedDescription,
		images: [sharedOpenGraphImage],
		site: '@ElShandrew',
		creator: '@ElShandrew',
	},
	verification: {
		google: 'AL5En1HMHtQ2Q0tI5CsdqAgKRlzJY-kU7qZ02BZtABQ',
	},
	icons: {
		icon: [{ url: '/favicon.ico', type: 'image/x-icon', sizes: 'any' }],
		apple: '/apple-touch-icon.png',
	},
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang='es' suppressHydrationWarning translate='no'>
			<head>
				<Script id='google-tag-manager' strategy='beforeInteractive'>
					{`if(!window.location.pathname.startsWith('/overlay/')&&!window.location.pathname.startsWith('/chat-widgets/overlay/')){(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-PPZXNM4Q');}`}
				</Script>
			</head>
			<body
				className={`${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable} ${geistSans.variable} ${geistMono.variable} ${unbounded.variable} flex min-h-screen flex-col font-sans antialiased`}
			>
				<noscript>
					<iframe
						src='https://www.googletagmanager.com/ns.html?id=GTM-PPZXNM4Q'
						height='0'
						title='Google Tag Manager'
						width='0'
						style={{ display: 'none', visibility: 'hidden' }}
					/>
				</noscript>
				<AppClarityProvider>
					<AppRollbarProvider>
						<ClerkProvider localization={esES}>
							<ThemeProvider attribute='class' defaultTheme='dark' enableSystem>
								<AppProviders>
									<Toaster richColors position='top-right' />
									<main className='w-full flex-grow'>{children}</main>
									<Footer />
								</AppProviders>
							</ThemeProvider>
						</ClerkProvider>
					</AppRollbarProvider>
				</AppClarityProvider>
			</body>
		</html>
	);
}
