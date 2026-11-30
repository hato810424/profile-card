import { describe, expect, it } from 'vitest';
import {
	HOURLY_CHART_PLOT_H,
	hourlyYAxis,
	hourlyYMaxFromPeak,
	minHourlyTickPixelGap,
} from '../src/card/charts.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import type { CardData } from '../src/card/types.ts';

const MIN_GAP = 24;

describe('hourlyYAxis', () => {
	it('sets ymax to next x10 above peak, +10 headroom when peak is on x10', () => {
		expect(hourlyYMaxFromPeak(104)).toBe(110);
		expect(hourlyYMaxFromPeak(100)).toBe(110);
		expect(hourlyYMaxFromPeak(40)).toBe(50);
	});

	it('drops intermediates too close to max (104 -> 0/50/110)', () => {
		const { yMax, ticks } = hourlyYAxis(104);
		expect(yMax).toBe(110);
		expect(ticks).toEqual([0, 50, 110]);
	});

	it('keeps no pair of tick labels closer than 24px on the plot', () => {
		const peaks = [8, 32, 104, 100, 67];
		for (const peak of peaks) {
			const { yMax, ticks } = hourlyYAxis(peak);
			expect(ticks[0]).toBe(0);
			expect(ticks[ticks.length - 1]).toBe(yMax);
			expect(minHourlyTickPixelGap(ticks, yMax, HOURLY_CHART_PLOT_H)).toBeGreaterThanOrEqual(
				MIN_GAP - 0.01,
			);
		}
	});

	it('renders hourly Y tick labels and grid lines in SVG', () => {
		const data = JSON.parse(
			readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
		) as CardData;
		const svg = renderProfileCard(data);
		expect(svg).toMatch(/<g id="hourly">[\s\S]*class="tick" text-anchor="end">0<\/text>/);
		expect(svg).toMatch(/id="hourly"[\s\S]*class="grid"/);
	});
});