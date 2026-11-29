import { describe, expect, it } from 'vitest';
import { hourlyYAxis, hourlyYMaxFromPeak } from '../src/card/charts.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import type { CardData } from '../src/card/types.ts';

describe('hourlyYAxis', () => {
	it('sets ymax to next x10 above peak, +10 headroom when peak is on x10', () => {
		expect(hourlyYMaxFromPeak(104)).toBe(110);
		expect(hourlyYMaxFromPeak(100)).toBe(110);
		expect(hourlyYMaxFromPeak(40)).toBe(50);
	});

	it('uses 3–4 ticks including 0 and max (e.g. 0/50/100/110 for peak ~104)', () => {
		const { yMax, ticks } = hourlyYAxis(104);
		expect(yMax).toBe(110);
		expect(ticks).toEqual([0, 50, 100, 110]);
		expect(ticks[0]).toBe(0);
		expect(ticks[ticks.length - 1]).toBe(yMax);
		expect(ticks.length).toBeGreaterThanOrEqual(3);
		expect(ticks.length).toBeLessThanOrEqual(4);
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