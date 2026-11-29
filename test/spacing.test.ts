import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import { maskAndGroupActivity } from '../src/card/activity.ts';
import type { CardData } from '../src/card/types.ts';

describe('SVG tspan spacing (camo-safe)', () => {
	const data = JSON.parse(
		readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
	) as CardData;
	data.recentActivity = maskAndGroupActivity(data.recentActivity);
	const svg = renderProfileCard(data);

	it('uses absolute-x meta tspans with spaced dot separators', () => {
		const meta = svg.match(/<text[^>]*class="meta"[^>]*>([\s\S]*?)<\/text>/)?.[1] ?? '';
		expect(meta).toMatch(/<tspan x="32\.00" class="meta-em">4\.51k<\/tspan>/);
		expect(meta).toContain('total contributions');
		expect(meta).toMatch(/<tspan x="[0-9.]+">repos<\/tspan>/);
		expect(meta).toContain('class="dot">&#160;&#183;&#160;</tspan>');
		expect(meta).toContain('Aizu-Wakamatsu, Japan');
	});

	it('positions legend name and percentage with explicit x', () => {
		expect(svg).toMatch(/<tspan x="46\.00" class="legend-name">TypeScript<\/tspan>/);
		expect(svg).toMatch(/class="legend-pct">72\.9%<\/tspan>/);
	});

	it('positions activity repo · detail with spaced dot', () => {
		expect(svg).toMatch(
			/class="act-repo">quickmail<\/tspan><tspan x="[^"]+" class="dot">&#160;&#183;&#160;<\/tspan>/,
		);
	});

	it('shows five grouped rows, sorted newest first', () => {
		expect(data.recentActivity).toHaveLength(5);
		expect(data.recentActivity[0].when).toBe('2 days ago');
		expect(data.recentActivity[1].when).toBe('3 days ago');
		expect(data.recentActivity[2].repo).toBe('quickmail');
		expect(data.recentActivity[2].commitCount).toBe(3);
		expect(svg).toContain('3 commits · Merge origin/main for deploy sync.');
		expect(svg).toContain('act-title-private');
		expect(svg).not.toContain('corp-internal-api');
	});

	it('uses distinct pull-request icon markup', () => {
		const prIcons = svg.match(/cx="8\.8" cy="3"/g);
		expect(prIcons?.length).toBeGreaterThanOrEqual(1);
	});
});