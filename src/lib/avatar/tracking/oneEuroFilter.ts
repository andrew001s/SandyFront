/** Scalar One Euro filter. Higher speed raises the cutoff to keep fast movement responsive. */
export class OneEuroFilter {
	private previousValue: number | null = null;
	private previousRawValue: number | null = null;
	private previousDerivative = 0;
	private previousTime: number | null = null;

	public constructor(
		private readonly minCutoff = 1.2,
		private readonly beta = 0.035,
		private readonly derivativeCutoff = 1,
	) {}

	private alpha(cutoff: number, deltaSeconds: number): number {
		const tau = 1 / (2 * Math.PI * cutoff);
		return 1 / (1 + tau / deltaSeconds);
	}

	public filter(value: number, timestampMs: number): number {
		if (!Number.isFinite(value)) return this.previousValue ?? 0;
		if (this.previousValue === null || this.previousTime === null) {
			this.previousValue = value;
			this.previousRawValue = value;
			this.previousTime = timestampMs;
			return value;
		}

		const deltaSeconds = Math.max(1 / 240, (timestampMs - this.previousTime) / 1000);
		const derivative = (value - (this.previousRawValue ?? value)) / deltaSeconds;
		const smoothedDerivative =
			this.previousDerivative +
			this.alpha(this.derivativeCutoff, deltaSeconds) * (derivative - this.previousDerivative);
		const cutoff = this.minCutoff + this.beta * Math.abs(smoothedDerivative);
		const filtered =
			this.previousValue + this.alpha(cutoff, deltaSeconds) * (value - this.previousValue);
		this.previousValue = filtered;
		this.previousRawValue = value;
		this.previousDerivative = smoothedDerivative;
		this.previousTime = timestampMs;
		return filtered;
	}

	public reset(): void {
		this.previousValue = null;
		this.previousRawValue = null;
		this.previousDerivative = 0;
		this.previousTime = null;
	}
}
