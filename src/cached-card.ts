import { WorkerEntrypoint } from 'cloudflare:workers';
import { buildCacheableCardResponseSafe } from './card-render-safe.ts';
import { CARD_CACHE_TAG, WARM_BYPASS_HEADER } from './card-http.ts';

export class CachedCard extends WorkerEntrypoint<Cloudflare.Env> {
	async invalidateCache(): Promise<void> {
		await this.ctx.cache.invalidate({ tags: [CARD_CACHE_TAG] });
	}

	async fetch(request: Request): Promise<Response> {
		const username = this.env.USERNAME || 'hato810424';
		const token = this.env.GITHUB_TOKEN;
		if (!token) {
			return new Response('GITHUB_TOKEN is not configured', { status: 503 });
		}
		const url = new URL(request.url);
		const utcOffset = url.searchParams.has('utcOffset')
			? Number(url.searchParams.get('utcOffset'))
			: 9;
		const cacheGeneration = this.env.CACHE_GENERATION ?? '10';
		const skipBudget = request.headers.get(WARM_BYPASS_HEADER) === '1';
		return buildCacheableCardResponseSafe({
			username,
			token,
			utcOffset: Number.isFinite(utcOffset) ? Math.trunc(utcOffset) : 9,
			cacheGeneration,
			request,
			waitUntil: (p) => this.ctx.waitUntil(p),
			onBackgroundComplete: () => this.invalidateCache(),
			skipBudget,
		});
	}
}