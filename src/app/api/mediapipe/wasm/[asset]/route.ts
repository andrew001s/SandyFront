import { NextResponse } from 'next/server';

const MEDIAPIPE_VERSION = '1.1.1';
const ALLOWED_ASSETS = new Set([
	'vision_wasm_internal.js',
	'vision_wasm_internal.wasm',
	'vision_wasm_module_internal.js',
	'vision_wasm_module_internal.wasm',
]);

export async function GET(_request: Request, context: { params: Promise<{ asset: string }> }) {
	const { asset } = await context.params;
	if (!ALLOWED_ASSETS.has(asset)) {
		return NextResponse.json({ error: 'WASM asset not found' }, { status: 404 });
	}

	const url = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm/${asset}`;
	try {
		const upstream = await fetch(url, { cache: 'force-cache' });
		if (!upstream.ok || !upstream.body) {
			return NextResponse.json({ error: 'WASM asset could not be loaded' }, { status: 502 });
		}

		return new Response(upstream.body, {
			status: 200,
			headers: {
				'Content-Type': asset.endsWith('.wasm') ? 'application/wasm' : 'application/javascript',
				'Cache-Control': 'public, max-age=31536000, immutable',
				'X-Content-Type-Options': 'nosniff',
			},
		});
	} catch (error) {
		console.error('[MediaPipe WASM proxy]', error);
		return NextResponse.json({ error: 'WASM asset could not be loaded' }, { status: 502 });
	}
}
