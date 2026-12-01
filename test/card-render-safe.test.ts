import { describe, expect, it, vi, afterEach } from 'vitest';
import {
	RENDER_BUDGET_MS,
	resolveRenderFallback,
} from '../src/card-render-safe.ts';
import { placeholderCardSvg } from '../src/card/placeholder.ts';

describe('resolveRenderFallback', () => {
	it('returns snapshot when available', () => {
		const snap = '<svg>saved</svg>';
		const r = resolveRenderFallback(snap, 'alice');
		expect(r.source).toBe('snapshot-fallback');
		expect(r.svg).toBe(snap);
	});

	it('returns placeholder when snapshot is missing', () => {
		const r = resolveRenderFallback(null, 'bob');
		expect(r.source).toBe('placeholder-fast');
		expect(r.svg).toBe(placeholderCardSvg('bob'));
	});
});

describe('render budget', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('RENDER_BUDGET_MS stays under GitHub camo limit', () => {
		expect(RENDER_BUDGET_MS).toBeLessThan(3000);
		expect(RENDER_BUDGET_MS).toBeGreaterThan(2000);
	});
});