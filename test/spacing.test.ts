import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import { maskAndGroupActivity } from '../src/card/activity.ts';
import type { CardData } from '../src/card/types.ts';
import { PRIVATE_COMMIT_LABEL } from '../src/card/private.ts';

describe('SVG nbsp boundaries (camo + resvg)', () => {
	const data = JSON.parse(
		readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
	) as CardData;
	data.recentActivity = maskAndGroupActivity(data.recentActivity);
	const svg = renderProfileCard(data);

	it('marks preserve text runs and single nbsp per boundary', () => {
		expect(svg).toContain('xml:space="preserve"');
		expect(svg).toContain('<tspan>hato810424&#160;</tspan><tspan class="name-aka">(hato)</tspan>');
		expect(svg).toContain(
			'<tspan class="meta-em">4.51k&#160;</tspan><tspan>total contributions&#160;·&#160;</tspan>',
		);
		expect(svg).toContain(
			'<tspan class="meta-em">22&#160;</tspan><tspan>repos&#160;·&#160;Joined&#160;</tspan>',
		);
		expect(svg).toContain(
			'<tspan class="meta-em">2020&#160;</tspan><tspan>· 6 years&#160;·&#160;Aizu-Wakamatsu, Japan</tspan>',
		);
		expect(svg).toContain('<tspan class="legend-name">TypeScript&#160;</tspan>');
		expect(svg).toContain(
			'<tspan class="act-repo">quickmail&#160;·&#160;</tspan><tspan>3 commits&#160;·&#160;Merge origin/main for deploy sync.</tspan>',
		);
		expect(svg).toContain(
			`<tspan class="act-repo act-repo-private">private repo&#160;·&#160;</tspan><tspan>${PRIVATE_COMMIT_LABEL}</tspan>`,
		);
	});

	it('never doubles &#160; across tspans or inline', () => {
		expect(svg).not.toMatch(/&#160;<\/tspan><tspan[^>]*>&#160;/);
		expect(svg).not.toContain('&#160;&#160;');
	});

	it('has no newlines inside preserve text runs', () => {
		const runs = [...svg.matchAll(/<text xml:space="preserve"[^>]*>([^<]*(?:<tspan[^>]*>[^<]*<\/tspan>)+[^<]*)<\/text>/g)];
		expect(runs.length).toBeGreaterThan(3);
		for (const [, inner] of runs) {
			expect(inner).not.toMatch(/\n\s+/);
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