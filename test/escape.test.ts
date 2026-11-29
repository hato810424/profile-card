import { describe, expect, it } from 'vitest';
import { escapeXml } from '../src/card/escape.ts';

describe('escapeXml', () => {
	it('escapes reserved characters', () => {
		expect(escapeXml(`a & b < c > d "e" 'f'`)).toBe(
			'a &amp; b &lt; c &gt; d &quot;e&quot; &apos;f&apos;',
		);
	});
});