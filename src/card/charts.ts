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

/** Y-axis ceiling: next multiple of 10 above peak; if peak is already on 10, add 10 headroom. */
export function hourlyYMaxFromPeak(peak: number): number {
	const p = Math.max(Math.ceil(peak), 1);
	const nextTen = Math.ceil(p / 10) * 10;
	if (p % 10 === 0) return nextTen + 10;
	return nextTen;
}

export const HOURLY_CHART_PLOT_H = 112;
const MIN_TICK_LABEL_GAP_PX = 24;
const MIN_TICK_GAP_STEP_RATIO = 0.35;

const TICK_STEPS = [50, 25, 20, 10, 5] as const;

function tickPixelGap(a: number, b: number, yMax: number, plotH: number): number {
	return (Math.abs(b - a) / yMax) * plotH;
}

function minAllowedTickGap(yMax: number, plotH: number, stepHint: number): number {
	const fromPixels = (MIN_TICK_LABEL_GAP_PX / plotH) * yMax;
	const fromStep = stepHint * MIN_TICK_GAP_STEP_RATIO;
	return Math.max(fromPixels, fromStep);
}

function buildHourlyTickCandidates(yMax: number): number[] {
	for (const step of TICK_STEPS) {
		const inner: number[] = [];
		for (let t = step; t < yMax; t += step) inner.push(t);
		const ticks = [...new Set([0, ...inner, yMax])].sort((a, b) => a - b);
		if (ticks.length >= 3 && ticks.length <= 4) return ticks;
	}
	const mid = Math.round(yMax / 2);
	const third = Math.round(yMax / 3);
	const twoThird = Math.round((2 * yMax) / 3);
	return [...new Set([0, third, twoThird, mid, yMax])]
		.sort((a, b) => a - b)
		.filter((t, i, arr) => i === 0 || t !== arr[i - 1])
		.slice(0, 4);
}

/** Drop intermediates too close to ymax or the previous kept label (pixel + step rules). */
export function filterHourlyTicks(
	candidates: number[],
	yMax: number,
	plotH: number,
): number[] {
	if (candidates.length <= 2) return candidates;
	const top = candidates[candidates.length - 1];
	const stepHint = top / Math.max(candidates.length - 1, 1);
	const minGap = minAllowedTickGap(yMax, plotH, stepHint);

	const kept: number[] = [candidates[0]];
	for (let i = 1; i < candidates.length - 1; i++) {
		const t = candidates[i];
		const gapToMaxVal = top - t;
		const gapToPrevVal = t - kept[kept.length - 1];
		if (gapToMaxVal < minGap || gapToPrevVal < minGap) continue;
		if (tickPixelGap(t, top, yMax, plotH) < MIN_TICK_LABEL_GAP_PX) continue;
		if (tickPixelGap(kept[kept.length - 1], t, yMax, plotH) < MIN_TICK_LABEL_GAP_PX) continue;
		kept.push(t);
	}
	kept.push(top);

	if (kept.length === 2 && top >= 20) {
		const mid = Math.round(top / 2);
		if (
			mid > 0 &&
			mid < top &&
			tickPixelGap(mid, top, yMax, plotH) >= MIN_TICK_LABEL_GAP_PX &&
			tickPixelGap(0, mid, yMax, plotH) >= MIN_TICK_LABEL_GAP_PX
		) {
			kept.splice(1, 0, mid);
		}
	}

	return [...new Set(kept)].sort((a, b) => a - b);
}

export function minHourlyTickPixelGap(
	ticks: number[],
	yMax: number,
	plotH: number,
): number {
	let min = Infinity;
	for (let i = 1; i < ticks.length; i++) {
		min = Math.min(min, tickPixelGap(ticks[i - 1], ticks[i], yMax, plotH));
	}
	return min;
}

/** Tick marks for the hourly bar chart (always includes 0 and yMax). */
export function hourlyYAxis(
	peak: number,
	plotH: number = HOURLY_CHART_PLOT_H,
): { yMax: number; ticks: number[] } {
	const yMax = hourlyYMaxFromPeak(peak);
	const candidates = buildHourlyTickCandidates(yMax);
	const ticks = filterHourlyTicks(candidates, yMax, plotH);
	return { yMax, ticks };
}