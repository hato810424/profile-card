import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	LEGEND_ITEM_GAP,
	layoutLanguageLegend,
	legendInterItemGaps,
} from '../src/card/legend-layout.ts';
import { renderProfileCard } from '../src/card/render.ts';
import type { CardData, LanguageSlice } from '../src/card/types.ts';

const prodLike: LanguageSlice[] = [
	{ name: 'TypeScript', color: '#3178c6', count: 100, pct: '52.1%' },
	{ name: 'Java', color: '#b07219', count: 50, pct: '26.0%' },
	{ name: 'Astro', color: '#ff5a03', count: 10, pct: '3.3%' },
	{ name: 'Python', color: '#3572A5', count: 8, pct: '2.8%' },
	{ name: 'JavaScript', color: '#f1e05a', count: 5, pct: '1.7%' },
];

describe('layoutLanguageLegend', () => {
	it('uses the same inter-item gap between every legend item (≤2px spread)', () => {
		const layout = layoutLanguageLegend(prodLike, 32);
		const gaps = legendInterItemGaps(layout);
		expect(gaps.length).toBe(4);
		for (const g of gaps) {
			expect(g).toBeCloseTo(LEGEND_ITEM_GAP, 5);
		}
		const spread = Math.max(...gaps) - Math.min(...gaps);
		expect(spread).toBeLessThanOrEqual(2);
	});

	it('renders legend swatch positions with even gaps in SVG', () => {
		const base = JSON.parse(
			readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
		) as CardData;
		const data: CardData = { ...base, languages: prodLike };
		const svg = renderProfileCard(data);
		const y = 306;
		const xs = [...svg.matchAll(new RegExp(`<rect x="([\\d.]+)" y="${y}"`, 'g'))].map((m) =>
			Number(m[1]),
		);
		expect(xs.length).toBe(5);
		const layout = layoutLanguageLegend(prodLike, 32);
		for (let i = 0; i < 5; i++) {
			expect(xs[i]).toBeCloseTo(layout[i].swatchX, 1);
		}
	});
});