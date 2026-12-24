import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_SAMPLES = 1200;
const MAX_JOINTS = 32;
const LOG_PATH = path.join(process.cwd(), 'docs', 'research', 'tracking-session-latest.json');
let logWriteQueue: Promise<void> = Promise.resolve();

type MetricRow = {
	name: string;
	confidence: number | null;
	offset: number | null;
	jitter: { rms: number; windowMs: number } | null;
};

type FingerBend = {
	side: 'left' | 'right';
	finger: 'thumb' | 'index' | 'middle' | 'ring' | 'little';
	jointAnglesDegrees: Array<number | null>;
};

type HandAssignment = {
	detectedSide: 'left' | 'right' | null;
	poseSide: 'left' | 'right' | null;
	side: 'left' | 'right';
	rigSide: 'left' | 'right';
	handednessReliable: boolean;
	poseMatched: boolean;
	handednessConfidence: number;
	wrist: { x: number; y: number } | null;
};

type DiagnosticSample = {
	at: string;
	phase:
		| 'unmarked'
		| 'quiet'
		| 'head'
		| 'left-arm'
		| 'right-arm'
		| 'both-arms'
		| 'hands-open'
		| 'hands-fist'
		| 'occlusion';
	target: 'avatar2d' | 'vrm';
	poseModel: 'lite' | 'full';
	performance: Record<string, number | null>;
	face: { confidence: number; misses: number; landmarkCount: number; tracked: boolean } | null;
	pose: { confidence: number; misses: number; joints: MetricRow[] } | null;
	hands: {
		confidence: number;
		misses: number;
		sideChanges: number;
		detected: number;
		assignments: HandAssignment[];
		joints: MetricRow[];
		fingerBends: FingerBend[];
	} | null;
};

type DiagnosticLog = {
	format: 'sandy-tracking-diagnostics-v1';
	sessionId: string;
	startedAt: string;
	endedAt: string | null;
	droppedSamples: number;
	samples: DiagnosticSample[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, fallback = 0): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeRows(value: unknown): MetricRow[] {
	if (!Array.isArray(value)) return [];
	return value.slice(0, MAX_JOINTS).flatMap((entry) => {
		if (!isRecord(entry) || typeof entry.name !== 'string') return [];
		const jitter = isRecord(entry.jitter)
			? {
					rms: Math.max(0, finite(entry.jitter.rms)),
					windowMs: Math.max(0, finite(entry.jitter.windowMs)),
				}
			: null;
		return [
			{
				name: entry.name.slice(0, 80),
				confidence:
					typeof entry.confidence === 'number' && Number.isFinite(entry.confidence)
						? Math.min(1, Math.max(0, entry.confidence))
						: null,
				offset:
					typeof entry.offset === 'number' && Number.isFinite(entry.offset)
						? Math.max(0, entry.offset)
						: null,
				jitter,
			},
		];
	});
}

function sanitizeFingerBends(value: unknown): FingerBend[] {
	if (!Array.isArray(value)) return [];
	const validFingers = new Set(['thumb', 'index', 'middle', 'ring', 'little']);
	return value.slice(0, 10).flatMap((entry) => {
		if (
			!isRecord(entry) ||
			(entry.side !== 'left' && entry.side !== 'right') ||
			typeof entry.finger !== 'string' ||
			!validFingers.has(entry.finger) ||
			!Array.isArray(entry.jointAnglesDegrees)
		) {
			return [];
		}
		return [
			{
				side: entry.side,
				finger: entry.finger as FingerBend['finger'],
				jointAnglesDegrees: entry.jointAnglesDegrees
					.slice(0, 3)
					.map((angle) =>
						typeof angle === 'number' && Number.isFinite(angle)
							? Math.min(180, Math.max(0, angle))
							: null,
					),
			},
		];
	});
}

function sanitizeHandAssignments(value: unknown): HandAssignment[] {
	if (!Array.isArray(value)) return [];
	return value.slice(0, 2).flatMap((entry) => {
		if (
			!isRecord(entry) ||
			(entry.side !== 'left' && entry.side !== 'right') ||
			(entry.rigSide !== 'left' && entry.rigSide !== 'right')
		) {
			return [];
		}
		const wrist = isRecord(entry.wrist)
			? { x: finite(entry.wrist.x), y: finite(entry.wrist.y) }
			: null;
		return [
			{
				detectedSide:
					entry.detectedSide === 'left' || entry.detectedSide === 'right'
						? entry.detectedSide
						: null,
				poseSide: entry.poseSide === 'left' || entry.poseSide === 'right' ? entry.poseSide : null,
				side: entry.side,
				rigSide: entry.rigSide,
				handednessReliable: entry.handednessReliable === true,
				poseMatched: entry.poseMatched === true,
				handednessConfidence: Math.min(1, Math.max(0, finite(entry.handednessConfidence))),
				wrist,
			},
		];
	});
}

function sanitizeSample(value: unknown): DiagnosticSample | null {
	if (!isRecord(value)) return null;
	const validPhases = new Set([
		'unmarked',
		'quiet',
		'head',
		'left-arm',
		'right-arm',
		'both-arms',
		'hands-open',
		'hands-fist',
		'occlusion',
	]);
	const performanceInput = isRecord(value.performance) ? value.performance : {};
	const performance = Object.fromEntries(
		[
			'faceFps',
			'poseFps',
			'handsFps',
			'faceInferenceMs',
			'poseInferenceMs',
			'handsInferenceMs',
		].map((key) => [
			key,
			typeof performanceInput[key] === 'number' && Number.isFinite(performanceInput[key])
				? performanceInput[key]
				: null,
		]),
	);
	const faceInput = isRecord(value.face) ? value.face : null;
	const poseInput = isRecord(value.pose) ? value.pose : null;
	const handsInput = isRecord(value.hands) ? value.hands : null;
	return {
		at:
			typeof value.at === 'string' && Number.isFinite(Date.parse(value.at))
				? value.at
				: new Date().toISOString(),
		phase:
			typeof value.phase === 'string' && validPhases.has(value.phase)
				? (value.phase as DiagnosticSample['phase'])
				: 'unmarked',
		target: value.target === 'avatar2d' ? 'avatar2d' : 'vrm',
		poseModel: value.poseModel === 'full' ? 'full' : 'lite',
		performance,
		face: faceInput
			? {
					confidence: finite(faceInput.confidence),
					misses: finite(faceInput.misses),
					landmarkCount: Math.max(0, Math.floor(finite(faceInput.landmarkCount))),
					tracked: faceInput.tracked === true,
				}
			: null,
		pose: poseInput
			? {
					confidence: finite(poseInput.confidence),
					misses: finite(poseInput.misses),
					joints: sanitizeRows(poseInput.joints),
				}
			: null,
		hands: handsInput
			? {
					confidence: finite(handsInput.confidence),
					misses: finite(handsInput.misses),
					sideChanges: finite(handsInput.sideChanges),
					detected: finite(handsInput.detected),
					assignments: sanitizeHandAssignments(handsInput.assignments),
					joints: sanitizeRows(handsInput.joints),
					fingerBends: sanitizeFingerBends(handsInput.fingerBends),
				}
			: null,
	};
}

function serializeLogWrite(operation: () => Promise<NextResponse>): Promise<NextResponse> {
	const result = logWriteQueue.then(operation);
	logWriteQueue = result.then(
		() => undefined,
		() => undefined,
	);
	return result;
}

export async function POST(request: NextRequest) {
	if (process.env.NODE_ENV !== 'development') {
		return NextResponse.json(
			{ error: 'Local tracking logs are only available in development.' },
			{ status: 404 },
		);
	}
	if (!request.headers.get('origin') || request.headers.get('origin') !== request.nextUrl.origin) {
		return NextResponse.json({ error: 'Same-origin request required.' }, { status: 403 });
	}
	const contentLength = Number(request.headers.get('content-length') ?? 0);
	if (contentLength > 24_000) {
		return NextResponse.json({ error: 'Diagnostic sample too large.' }, { status: 413 });
	}

	let body: unknown;
	try {
		const rawBody = await request.text();
		if (new TextEncoder().encode(rawBody).byteLength > 24_000) {
			return NextResponse.json({ error: 'Diagnostic sample too large.' }, { status: 413 });
		}
		body = JSON.parse(rawBody);
	} catch {
		return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
	}
	if (
		!isRecord(body) ||
		typeof body.sessionId !== 'string' ||
		!/^[a-zA-Z0-9-]{1,80}$/.test(body.sessionId)
	) {
		return NextResponse.json({ error: 'Invalid tracking log session.' }, { status: 400 });
	}

	return serializeLogWrite(async () => {
		await mkdir(path.dirname(LOG_PATH), { recursive: true });
		if (body.action === 'start') {
			const log: DiagnosticLog = {
				format: 'sandy-tracking-diagnostics-v1',
				sessionId: body.sessionId as string,
				startedAt: new Date().toISOString(),
				endedAt: null,
				droppedSamples: 0,
				samples: [],
			};
			await writeFile(LOG_PATH, `${JSON.stringify(log, null, 2)}\n`, 'utf8');
			return NextResponse.json({ ok: true, savedTo: 'docs/research/tracking-session-latest.json' });
		}

		let log: DiagnosticLog;
		try {
			log = JSON.parse(await readFile(LOG_PATH, 'utf8')) as DiagnosticLog;
		} catch {
			return NextResponse.json({ error: 'Start a tracking log session first.' }, { status: 409 });
		}
		if (log.sessionId !== body.sessionId) {
			return NextResponse.json({ error: 'Tracking log session expired.' }, { status: 409 });
		}

		if (body.action === 'sample') {
			const sample = sanitizeSample(body.sample);
			if (!sample)
				return NextResponse.json({ error: 'Invalid diagnostic sample.' }, { status: 400 });
			log.samples.push(sample);
			if (log.samples.length > MAX_SAMPLES) {
				log.samples.shift();
				log.droppedSamples += 1;
			}
		} else if (body.action === 'stop') {
			log.endedAt = new Date().toISOString();
		} else {
			return NextResponse.json({ error: 'Unknown tracking log action.' }, { status: 400 });
		}
		await writeFile(LOG_PATH, `${JSON.stringify(log, null, 2)}\n`, 'utf8');
		return NextResponse.json({ ok: true, sampleCount: log.samples.length });
	});
}
