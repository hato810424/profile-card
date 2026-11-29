import { describe, expect, it } from 'vitest';
import { hourlyYAxis } from '../src/card/charts.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import type { CardData } from '../src/card/types.ts';

describe('hourlyYAxis', () => {
	it('produces rounded ticks like 0/50/100/150 for typical peaks', () => {
		const { yMax, ticks } = hourlyYAxis(108);
		expect(yMax).toBe(150);
		expect(ticks).toEqual([0, 50, 100, 150]);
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