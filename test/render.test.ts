import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProfileCard } from '../src/card/render.ts';
import type { CardData } from '../src/card/types.ts';

describe('renderProfileCard', () => {
	it('produces camo-safe SVG without scripts or external refs', () => {
		const data = JSON.parse(
			readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
		) as CardData;
		const svg = renderProfileCard(data);
		expect(svg.startsWith('<?xml')).toBe(true);
		expect(svg).toContain('hato810424');
		expect(svg).toContain('Contributions last year');
		expect(svg).toContain('Recent activity');
		expect(svg).not.toMatch(/<script/i);
		expect(svg).not.toMatch(/href="https?:/i);
		expect(svg).not.toContain('peak');
	});
});