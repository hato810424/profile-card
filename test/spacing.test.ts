import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import { DOT_SEP } from '../src/card/text-layout.ts';
import { maskAndGroupActivity } from '../src/card/activity.ts';
import type { CardData } from '../src/card/types.ts';

describe('SVG tspan spacing (camo-safe)', () => {
	const data = JSON.parse(
		readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
	) as CardData;
	data.recentActivity = maskAndGroupActivity(data.recentActivity);
	const svg = renderProfileCard(data);

	it('uses non-collapsing dot separators in meta line', () => {
		expect(svg).toContain(DOT_SEP);
		const meta = svg.match(/<text[^>]*class="meta"[^>]*>([\s\S]*?)<\/text>/)?.[1] ?? '';
		expect(meta).toContain('total contributions');
		expect(meta).toContain('repos');
		expect(meta).not.toMatch(/<\/tspan>total contributions/);
		expect(meta).not.toMatch(/<\/tspan>repos/);
		expect(meta).toContain('Aizu-Wakamatsu, Japan');
	});

	it('puts legend percentage in a separate dx tspan', () => {
		expect(svg).toMatch(
			/<tspan class="legend-name">TypeScript<\/tspan><tspan class="legend-pct" dx="6">72\.9%<\/tspan>/,
		);
	});

	it('spaces activity repo and detail with dot separator', () => {
		expect(svg).toMatch(
			/<tspan class="act-repo">quickmail<\/tspan><tspan class="dot" dx="4">&#160;&#183;&#160;<\/tspan><tspan dx="4">3 commits · Merge origin\/main/,
		);
		expect(svg).not.toMatch(/<\/tspan>·/);
	});

	it('shows grouped commit and private demo rows', () => {
		expect(svg).toContain('3 commits · Merge origin/main for deploy sync.');
		expect(svg).toContain('act-title-private');
		expect(svg).toContain('private repo');
		expect(svg).not.toContain('corp-internal-api');
		expect(svg).not.toContain('SECRET');
	});
});