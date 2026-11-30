import { WorkerEntrypoint } from 'cloudflare:workers';
import { buildCacheableCardResponse, CARD_CACHE_TAG } from './card-http.ts';

export class CachedCard extends WorkerEntrypoint<Cloudflare.Env> {
	/** Scoped to this entrypoint — must run here so Workers Cache sees the tag. */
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
		const cacheGeneration = this.env.CACHE_GENERATION ?? '8';
		return buildCacheableCardResponse(
			username,
			token,
			Number.isFinite(utcOffset) ? Math.trunc(utcOffset) : 9,
			cacheGeneration,
			request,
		);
	}
}