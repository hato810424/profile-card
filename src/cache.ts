/** Camo-friendly Workers Cache policy (RFC 9111). */
export const CACHE_CONTROL_PUBLIC =
	'public, max-age=1800, s-maxage=7200, stale-while-revalidate=86400';

export const UNCACHEABLE_CONTROL = 'private, no-store';

/** Short TTL so camo retries soon; must not be confused with full card caching. */
export const PLACEHOLDER_CACHE_CONTROL = 'public, max-age=60, must-revalidate';

export function svgResponse(svg: string, extraHeaders?: Record<string, string>): Response {
	return new Response(svg, {
		headers: {
			'Content-Type': 'image/svg+xml; charset=utf-8',
			...extraHeaders,
		},
	});
}