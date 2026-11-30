/** Bump when SVG layout or data semantics change to invalidate Workers Cache API entries. */
export const CACHE_NAME = 'profile-card-v2';
/** Camo-friendly CDN caching with stale-while-revalidate. */
export const CACHE_CONTROL =
	'public, max-age=1800, s-maxage=3600, stale-while-revalidate=86400';

export async function getCachedSvg(
	cacheKey: string,
	generate: () => Promise<string>,
	waitUntil: (p: Promise<unknown>) => void,
): Promise<string> {
	const cache = await caches.open(CACHE_NAME);
	const url = new URL(`https://cache.local/${encodeURIComponent(cacheKey)}`);
	const hit = await cache.match(url);
	if (hit) return hit.text();

	const svg = await generate();
	const response = new Response(svg, {
		headers: {
			'Content-Type': 'image/svg+xml; charset=utf-8',
			'Cache-Control': CACHE_CONTROL,
		},
	});
	waitUntil(cache.put(url, response.clone()));
	return svg;
}

export function svgResponse(svg: string, extraHeaders?: Record<string, string>): Response {
	return new Response(svg, {
		headers: {
			'Content-Type': 'image/svg+xml; charset=utf-8',
			'Cache-Control': CACHE_CONTROL,
			...extraHeaders,
		},
	});
}