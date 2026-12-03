import { CACHE_CONTROL_PUBLIC, svgResponse, UNCACHEABLE_CONTROL } from './cache.ts';
import { renderProfileCard } from './card/render.ts';
import { fetchCardData } from './github/fetch-card-data.ts';

export const CARD_CACHE_TAG = 'profile-card';

/** Cron / internal warm: skip camo render budget without changing the URL cache key. */
export const WARM_BYPASS_HEADER = 'X-Profile-Card-Warm';

export type ProfileCardCacheHeader =
	| 'BYPASS'
	| 'no-store'
	| 'edge-hit'
	| 'edge-miss'
	| 'edge-revalidated'
	| 'edge-unknown'
	| 'origin';

export function parseUtcOffset(raw: string | undefined): number {
	if (raw == null || raw === '') return 9;
	const n = Number(raw);
	if (!Number.isFinite(n) || n < -14 || n > 14) return 9;
	return Math.trunc(n);
}

export function isDebugFlag(raw: string | undefined): boolean {
	return raw === '1' || raw === 'true';
}

export function isCardPath(pathname: string): boolean {
	return pathname === '/' || pathname === '/api/card';
}

/** Weak ETag from generation + payload length (sufficient for 304 revalidation). */
export function etagForSvg(cacheGeneration: string, svg: string): string {
	return `"g${cacheGeneration}-${svg.length}-${svg.charCodeAt(svg.length - 1) ?? 0}"`;
}

export function mapCfCacheStatus(cf: string | null): ProfileCardCacheHeader {
	if (cf === 'HIT') return 'edge-hit';
	if (cf === 'MISS') return 'edge-miss';
	if (cf === 'REVALIDATED') return 'edge-revalidated';
	if (cf) return 'edge-unknown';
	return 'origin';
}

export async function buildCardSvg(
	username: string,
	token: string,
	utcOffset: number,
): Promise<string> {
	const data = await fetchCardData(username, token, utcOffset);
	return renderProfileCard(data);
}

export function cardResponseHeaders(
	cacheGeneration: string,
	svg: string,
	extra?: Record<string, string>,
): Headers {
	const headers = new Headers({
		'Content-Type': 'image/svg+xml; charset=utf-8',
		'Cache-Control': CACHE_CONTROL_PUBLIC,
		'Cache-Tag': CARD_CACHE_TAG,
		ETag: etagForSvg(cacheGeneration, svg),
		...extra,
	});
	return headers;
}

export async function buildCacheableCardResponse(
	username: string,
	token: string,
	utcOffset: number,
	cacheGeneration: string,
	request: Request,
): Promise<Response> {
	const svg = await buildCardSvg(username, token, utcOffset);
	const etag = etagForSvg(cacheGeneration, svg);
	const headers = cardResponseHeaders(cacheGeneration, svg, {
		'X-Profile-Card-Cache': 'origin',
	});
	if (request.headers.get('If-None-Match') === etag) {
		return new Response(null, { status: 304, headers });
	}
	return new Response(svg, { headers });
}

export function buildBypassCardResponse(svg: string): Response {
	return svgResponse(svg, {
		'Cache-Control': UNCACHEABLE_CONTROL,
		'X-Profile-Card-Cache': 'BYPASS',
	});
}

export function annotateEdgeResponse(res: Response): Response {
	const headers = new Headers(res.headers);
	headers.set('X-Profile-Card-Cache', mapCfCacheStatus(res.headers.get('Cf-Cache-Status')));
	return new Response(res.body, { status: res.status, headers });
}