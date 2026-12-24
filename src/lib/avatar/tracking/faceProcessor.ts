import type { Avatar2dFaceTracking } from '@/lib/avatar2d/types';
import { OneEuroFilter } from './oneEuroFilter';

const FILTERED_FIELDS = [
	'angleX',
	'angleY',
	'angleZ',
	'eyeLOpen',
	'eyeROpen',
	'eyeBallX',
	'eyeBallY',
	'browLY',
	'browRY',
	'smile',
	'mouthOpen',
	'vowel',
] as const satisfies readonly (keyof Avatar2dFaceTracking)[];

/** Stabilizes normalized facial channels and supports a short neutral-pose calibration. */
export class FaceTrackingProcessor {
	private readonly filters = Object.fromEntries(
		FILTERED_FIELDS.map((field) => [
			field,
			field === 'eyeLOpen' || field === 'eyeROpen'
				? new OneEuroFilter(4, 0.05)
				: field === 'mouthOpen'
					? new OneEuroFilter(2.2, 0.045)
					: field === 'angleX' || field === 'angleY' || field === 'angleZ'
						? new OneEuroFilter(1, 0.01)
						: field === 'eyeBallX' || field === 'eyeBallY'
							? new OneEuroFilter(1.2, 0.02)
							: new OneEuroFilter(),
		]),
	) as Record<(typeof FILTERED_FIELDS)[number], OneEuroFilter>;
	private readonly rotationFilters = {
		pitch: new OneEuroFilter(1, 0.01),
		yaw: new OneEuroFilter(1, 0.01),
		roll: new OneEuroFilter(1, 0.01),
	};
	private calibrationSamples: Avatar2dFaceTracking[] = [];
	private calibrationComplete = false;
	private calibration: Pick<
		Avatar2dFaceTracking,
		'angleX' | 'angleY' | 'angleZ' | 'eyeBallX' | 'eyeBallY' | 'headRotation'
	> | null = null;
	private sensitivity = 1;
	private mirrorX = true;

	public get isCalibrating(): boolean {
		return this.calibrationSamples.length > 0 && this.calibrationSamples.length < 30;
	}

	public get calibrationProgress(): number {
		return this.calibrationComplete ? 1 : this.calibrationSamples.length / 30;
	}

	public beginCalibration(): void {
		this.calibrationSamples = [];
		this.calibration = null;
		this.calibrationComplete = false;
		for (const filter of [...Object.values(this.filters), ...Object.values(this.rotationFilters)])
			filter.reset();
	}

	public setSensitivity(value: number): void {
		this.sensitivity = Math.max(0.5, Math.min(2.5, value));
	}

	public setMirrorX(value: boolean): void {
		if (this.mirrorX === value) return;
		this.mirrorX = value;
		// Every channel is affected by mirroring: horizontal values change sign,
		// while left/right channels exchange sides. Drop stale filter history so
		// the avatar does not briefly keep the previous orientation after toggling.
		for (const filter of [...Object.values(this.filters), ...Object.values(this.rotationFilters)])
			filter.reset();
	}

	public reset(): void {
		this.calibrationSamples = [];
		this.calibration = null;
		this.calibrationComplete = false;
		for (const filter of [...Object.values(this.filters), ...Object.values(this.rotationFilters)])
			filter.reset();
	}

	public process(frame: Avatar2dFaceTracking, timestamp: number): Avatar2dFaceTracking {
		if (this.calibrationSamples.length > 0 && this.calibrationSamples.length < 30) {
			this.calibrationSamples.push(frame);
			if (this.calibrationSamples.length === 30) this.finishCalibration();
		}

		const baseline = this.calibration;
		const collectingCalibration =
			this.calibrationSamples.length > 0 && this.calibrationSamples.length < 30;
		const calibrated: Avatar2dFaceTracking = baseline
			? {
					...frame,
					angleX: frame.angleX - baseline.angleX,
					angleY: frame.angleY - baseline.angleY,
					angleZ: frame.angleZ - baseline.angleZ,
					eyeBallX: frame.eyeBallX - baseline.eyeBallX,
					eyeBallY: frame.eyeBallY - baseline.eyeBallY,
					headRotation:
						frame.headRotation && baseline.headRotation
							? {
									pitch: frame.headRotation.pitch - baseline.headRotation.pitch,
									yaw: frame.headRotation.yaw - baseline.headRotation.yaw,
									roll: frame.headRotation.roll - baseline.headRotation.roll,
								}
							: frame.headRotation,
				}
			: collectingCalibration
				? {
						...frame,
						angleX: 0,
						angleY: 0,
						angleZ: 0,
						eyeBallX: 0,
						eyeBallY: 0,
						headRotation: frame.headRotation ? { pitch: 0, yaw: 0, roll: 0 } : undefined,
					}
				: {
						...frame,
						headRotation: frame.headRotation ? { ...frame.headRotation } : undefined,
						blendshapes: frame.blendshapes ? { ...frame.blendshapes } : undefined,
					};
		if (this.mirrorX) {
			calibrated.angleX *= -1;
			calibrated.angleZ *= -1;
			calibrated.eyeBallX *= -1;
			[calibrated.eyeLOpen, calibrated.eyeROpen] = [calibrated.eyeROpen, calibrated.eyeLOpen];
			[calibrated.browLY, calibrated.browRY] = [calibrated.browRY, calibrated.browLY];
			if (calibrated.blendshapes) {
				const sourceBlendshapes = calibrated.blendshapes;
				calibrated.blendshapes = Object.fromEntries(
					Object.entries(sourceBlendshapes).map(([name, value]) => [
						name.replace(/Left|Right/g, (side) => (side === 'Left' ? 'Right' : 'Left')),
						value,
					]),
				);
			}
			if (calibrated.headRotation) {
				calibrated.headRotation = {
					...calibrated.headRotation,
					yaw: -calibrated.headRotation.yaw,
					roll: -calibrated.headRotation.roll,
				};
			}
		}
		calibrated.angleX *= this.sensitivity;
		calibrated.angleY *= this.sensitivity;
		calibrated.angleZ *= this.sensitivity;
		calibrated.eyeBallX *= this.sensitivity;
		calibrated.eyeBallY *= this.sensitivity;
		if (calibrated.headRotation) {
			calibrated.headRotation = {
				pitch: calibrated.headRotation.pitch * this.sensitivity,
				yaw: calibrated.headRotation.yaw * this.sensitivity,
				roll: calibrated.headRotation.roll * this.sensitivity,
			};
		}

		const result = { ...calibrated };
		for (const field of FILTERED_FIELDS) {
			result[field] = this.filters[field].filter(calibrated[field], timestamp);
		}
		if (result.headRotation) {
			result.headRotation = {
				pitch: this.rotationFilters.pitch.filter(result.headRotation.pitch, timestamp),
				yaw: this.rotationFilters.yaw.filter(result.headRotation.yaw, timestamp),
				roll: this.rotationFilters.roll.filter(result.headRotation.roll, timestamp),
			};
		}
		return result;
	}

	private finishCalibration(): void {
		const average = (selector: (frame: Avatar2dFaceTracking) => number) =>
			this.calibrationSamples.reduce((sum, frame) => sum + selector(frame), 0) /
			this.calibrationSamples.length;
		const averageAngle = (selector: (frame: Avatar2dFaceTracking) => number) => {
			const { sin, cos } = this.calibrationSamples.reduce(
				(result, frame) => {
					const value = selector(frame);
					result.sin += Math.sin(value);
					result.cos += Math.cos(value);
					return result;
				},
				{ sin: 0, cos: 0 },
			);
			return Math.atan2(sin, cos);
		};
		const hasHeadRotation = this.calibrationSamples.every((frame) => frame.headRotation);
		this.calibration = {
			angleX: average((frame) => frame.angleX),
			angleY: average((frame) => frame.angleY),
			angleZ: average((frame) => frame.angleZ),
			eyeBallX: average((frame) => frame.eyeBallX),
			eyeBallY: average((frame) => frame.eyeBallY),
			headRotation: hasHeadRotation
				? {
						pitch: averageAngle((frame) => frame.headRotation?.pitch ?? 0),
						yaw: averageAngle((frame) => frame.headRotation?.yaw ?? 0),
						roll: averageAngle((frame) => frame.headRotation?.roll ?? 0),
					}
				: undefined,
		};
		this.calibrationSamples = [];
		this.calibrationComplete = true;
	}
}
