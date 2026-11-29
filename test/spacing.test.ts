import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import { maskAndGroupActivity } from '../src/card/activity.ts';
import type { CardData } from '../src/card/types.ts';

function inlineRun(svg: string, className: string): string {
	return svg.match(new RegExp(`<text[^>]*class="${className}"[^>]*>([\\s\\S]*?)<\\/text>`))?.[1] ?? '';
}

describe('SVG flowing inline tspans (no width estimation)', () => {
	const data = JSON.parse(
		readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
	) as CardData;
	data.recentActivity = maskAndGroupActivity(data.recentActivity);
	const svg = renderProfileCard(data);

	it('meta line uses one text with flowing tspans and literal spaces', () => {
		const meta = inlineRun(svg, 'meta');
		expect(meta).toContain('<tspan class="meta-em">4.51k</tspan>');
		expect(meta).toContain('<tspan> total contributions · </tspan>');
		expect(meta).toContain('<tspan class="meta-em">22</tspan>');
		expect(meta).toContain('<tspan> repos · Joined </tspan>');
		expect(meta).toContain('Aizu-Wakamatsu, Japan');
		expect(meta).not.toMatch(/<tspan[^>]*\s(x|dx)=/);
	});

	it('legend uses fixed columns and flowing name + pct', () => {
		expect(svg).toMatch(/<text x="46" y="313" class="legend">/);
		expect(svg).toContain(
			'<tspan class="legend-name">TypeScript </tspan><tspan class="legend-pct">72.9%</tspan>',
		);
		expect(svg).not.toMatch(/class="legend"[^>]*>[\s\S]*<tspan[^>]*\sdx=/);
	});

	it('activity title is one flowing text per row', () => {
		expect(svg).toContain(
			'<tspan class="act-repo">quickmail · </tspan><tspan>3 commits · Merge origin/main for deploy sync.</tspan>',
		);
		const actTitles = [...svg.matchAll(/class="act-title[^"]*">([\s\S]*?)<\/text>/g)].map((m) => m[1]);
		for (const run of actTitles) {
			expect(run).not.toMatch(/<tspan[^>]*\s(x|dx)=/);
		}
	});

	it('shows five grouped rows, sorted newest first', () => {
		expect(data.recentActivity).toHaveLength(5);
		expect(data.recentActivity[0].when).toBe('2 days ago');
		expect(svg).toContain('act-title-private');
		expect(svg).not.toContain('corp-internal-api');
	});

	it('uses distinct pull-request icon markup', () => {
		expect(svg.match(/cx="8\.8" cy="3"/g)?.length).toBeGreaterThanOrEqual(1);
	});
});