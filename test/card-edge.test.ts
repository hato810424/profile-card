import { describe, expect, it } from 'vitest';
import {
	CACHE_CONTROL_PUBLIC,
	UNCACHEABLE_CONTROL,
} from '../src/cache.ts';
import {
	annotateEdgeResponse,
	buildBypassCardResponse,
	etagForSvg,
	isCardPath,
	mapCfCacheStatus,
} from '../src/card-http.ts';

describe('Workers Cache card HTTP', () => {
	it('marks card paths', () => {
		expect(isCardPath('/')).toBe(true);
		expect(isCardPath('/api/card')).toBe(true);
		expect(isCardPath('/api/debug')).toBe(false);
	});

	it('uses public cache-control on cacheable responses and no-store on bypass', () => {
		const bypass = buildBypassCardResponse('<svg/>');
		expect(bypass.headers.get('Cache-Control')).toBe(UNCACHEABLE_CONTROL);
		expect(bypass.headers.get('X-Profile-Card-Cache')).toBe('BYPASS');
		expect(CACHE_CONTROL_PUBLIC).toContain('stale-while-revalidate');
	});

	it('maps Cf-Cache-Status to X-Profile-Card-Cache', () => {
		expect(mapCfCacheStatus('HIT')).toBe('edge-hit');
		expect(mapCfCacheStatus('MISS')).toBe('edge-miss');
		const raw = new Response('<svg/>', { headers: { 'Cf-Cache-Status': 'HIT' } });
		const annotated = annotateEdgeResponse(raw);
		expect(annotated.headers.get('X-Profile-Card-Cache')).toBe('edge-hit');
	});

	it('supports conditional 304 via stable etag', () => {
		const svg = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';
		const etag = etagForSvg('9', svg);
		expect(etag).toBe(etagForSvg('9', svg));
		expect(etag.startsWith('"g9-')).toBe(true);
	});
});