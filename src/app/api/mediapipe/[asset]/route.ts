import { NextResponse } from 'next/server';

const MEDIAPIPE_VERSION = '1.1.1';
const ALLOWED_ASSETS = new Set(['vision_bundle.js']);

export async function GET(_request: Request, context: { params: Promise<{ asset: string }> }) {
	const { asset } = await context.params;
	if (!ALLOWED_ASSETS.has(asset)) {
		return NextResponse.json({ error: 'MediaPipe asset not found' }, { status: 404 });
	}

	const url = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/${asset}`;
	try {
		const upstream = await fetch(url, { cache: 'force-cache' });
		if (!upstream.ok || !upstream.body) {
			return NextResponse.json({ error: 'MediaPipe asset could not be loaded' }, { status: 502 });
		}

		return new Response(upstream.body, {
			status: 200,
			headers: {
				'Content-Type': 'application/javascript',
				'Cache-Control': 'public, max-age=31536000, immutable',
				'X-Content-Type-Options': 'nosniff',
			},
		});
	} catch (error) {
		console.error('[MediaPipe bundle proxy]', error);
		return NextResponse.json({ error: 'MediaPipe asset could not be loaded' }, { status: 502 });
	}
}
