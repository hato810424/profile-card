import { describe, expect, it } from 'vitest';
import { flowTspans } from '../src/card/text-layout.ts';

describe('flowTspans boundary encoding', () => {
	it('emits one nbsp between adjacent parts', () => {
		const s = flowTspans([
			{ text: 'hato810424' },
			{ text: ' (hato)', class: 'aka' },
		]);
		expect(s).toBe('<tspan>hato810424&#160;</tspan><tspan class="aka">(hato)</tspan>');
		expect(s).not.toMatch(/&#160;<\/tspan><tspan[^>]*>&#160;/);
	});
});