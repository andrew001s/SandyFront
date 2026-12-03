'use client';

import { SupportWatermark } from '@/containers/avatar/components/common/SupportWatermark';
import { speechCaptionManager } from '@/lib/speechCaptionManager';
import { useEffect, useState } from 'react';

export default function CaptionsOverlayPage() {
	const [caption, setCaption] = useState('');

	useEffect(() => speechCaptionManager.subscribe(setCaption), []);

	return (
		<main className='fixed inset-0 flex items-end justify-center bg-transparent px-[5vw] pb-[7vh]'>
			<div aria-atomic='true' aria-live='polite' className='max-w-[88vw] text-center'>
				{caption && (
					<p className='rounded-2xl border border-white/15 bg-black/65 px-6 py-3 font-semibold text-2xl text-white shadow-[0_3px_20px_rgba(0,0,0,0.65)] [text-shadow:0_2px_3px_rgba(0,0,0,0.9)] sm:text-3xl'>
						{caption}
					</p>
				)}
			</div>
			<SupportWatermark />
		</main>
	);
}
