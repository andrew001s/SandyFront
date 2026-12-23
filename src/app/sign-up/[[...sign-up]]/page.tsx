import { noIndexMetadata } from '@/lib/seo';
import { SignUp } from '@clerk/nextjs';
import type { Metadata } from 'next';

export const metadata: Metadata = noIndexMetadata;

export default function SignUpPage() {
	return (
		<div data-entrance='fade' className='flex min-h-screen items-center justify-center'>
			<SignUp forceRedirectUrl='/avatar' fallbackRedirectUrl='/avatar' />
		</div>
	);
}
