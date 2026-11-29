/** d3.curveMonotoneX-compatible cubic path (Fritsch–Carlson). */
export function monotoneCubicPath(points: Array<{ x: number; y: number }>): string {
	const n = points.length;
	if (n === 0) return '';
	if (n === 1) return `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;

	const xs = points.map((p) => p.x);
	const ys = points.map((p) => p.y);
	const dx: number[] = [];
	const slopes: number[] = [];
	for (let i = 0; i < n - 1; i++) {
		const d = xs[i + 1] - xs[i];
		dx.push(d);
		slopes.push(d !== 0 ? (ys[i + 1] - ys[i]) / d : 0);
	}

	const m = new Array<number>(n).fill(0);
	m[0] = slopes[0];
	m[n - 1] = slopes[n - 2];
	for (let i = 1; i < n - 1; i++) {
		if (slopes[i - 1] * slopes[i] <= 0) m[i] = 0;
		else m[i] = (slopes[i - 1] + slopes[i]) / 2;
	}

	for (let i = 0; i < n - 1; i++) {
		if (slopes[i] === 0) {
			m[i] = 0;
			m[i + 1] = 0;
		} else {
			const a = m[i] / slopes[i];
			const b = m[i + 1] / slopes[i];
			const s = a * a + b * b;
			if (s > 9) {
				const t = 3 / Math.sqrt(s);
				m[i] = t * a * slopes[i];
				m[i + 1] = t * b * slopes[i];
			}
		}
	}

	const parts = [`M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`];
	for (let i = 0; i < n - 1; i++) {
		const c1x = xs[i] + dx[i] / 3;
		const c1y = ys[i] + (m[i] * dx[i]) / 3;
		const c2x = xs[i + 1] - dx[i] / 3;
		const c2y = ys[i + 1] - (m[i + 1] * dx[i]) / 3;
		parts.push(
			`C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${xs[i + 1].toFixed(2)},${ys[i + 1].toFixed(2)}`,
		);
	}
	return parts.join(' ');
}

const roundRobinState = { offset: 0 };

/** Match productive-time-card offset bucketing for fractional UTC offsets. */
export function adjustUtcHourOffset(offset: number): number {
	if (offset % 1 === 0) return offset;
	const frac = offset % 1;
	if ((frac > 0.29 && frac < 0.31) || (frac < -0.29 && frac > -0.31)) {
		roundRobinState.offset = (roundRobinState.offset + 1) % 2;
		return roundRobinState.offset === 0 ? Math.floor(offset) : Math.ceil(offset);
	}
	if ((frac > 0.44 && frac < 0.46) || (frac < -0.44 && frac > -0.45)) {
		roundRobinState.offset = (roundRobinState.offset + 1) % 4;
		return roundRobinState.offset === 0 ? Math.floor(offset) : Math.ceil(offset);
	}
	return Math.floor(offset);
}

export function bucketHourLocal(utcHour: number, utcOffset: number): number {
	const after = adjustUtcHourOffset(utcHour + utcOffset);
	if (after < 0) return 24 + after;
	if (after > 23) return after - 24;
	return after;
}

const HOURLY_TICK_STEPS = [5, 10, 25, 50, 100, 200, 500] as const;

function hourlyTickStep(peak: number): number {
	let chosen: (typeof HOURLY_TICK_STEPS)[number] = HOURLY_TICK_STEPS[0];
	for (const step of HOURLY_TICK_STEPS) {
		const intervals = Math.ceil(peak / step);
		if (intervals < 3 || intervals > 6) continue;
		chosen = step;
	}
	return chosen;
}

/** Nice Y-axis ceiling and tick marks for the hourly bar chart (e.g. 0/50/100/150). */
export function hourlyYAxis(peak: number): { yMax: number; ticks: number[] } {
	const dataPeak = Math.max(peak, 1);
	const step = hourlyTickStep(dataPeak);
	const intervals = Math.max(3, Math.ceil(dataPeak / step));
	const yMax = step * intervals;
	const ticks: number[] = [];
	for (let t = 0; t <= yMax; t += step) ticks.push(t);
	return { yMax, ticks };
}