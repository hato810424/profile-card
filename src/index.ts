import { Hono } from 'hono';
import {
	annotateEdgeResponse,
	buildBypassCardResponse,
	buildCardSvg,
	isCardPath,
	isDebugFlag,
	parseUtcOffset,
	WARM_BYPASS_HEADER,
} from './card-http.ts';
import { UNCACHEABLE_CONTROL } from './cache.ts';
import { CachedCard } from './cached-card.ts';
import { fetchDebugReport } from './github/fetch-card-data.ts';

export { CachedCard };

const app = new Hono<{ Bindings: Cloudflare.Env }>();

app.get('/api/debug', async (c) => {
	const username = c.env.USERNAME || 'hato810424';
	const token = c.env.GITHUB_TOKEN as string | undefined;
	if (!token) {
		return c.json({ error: 'GITHUB_TOKEN is not configured' }, 503);
	}
	const utcOffset = parseUtcOffset(c.req.query('utcOffset'));
	const report = await fetchDebugReport(username, token, utcOffset);
	return c.json(report, 200, { 'Cache-Control': UNCACHEABLE_CONTROL });
});

async function fetchLiveBypass(
	request: Request,
	env: Cloudflare.Env,
): Promise<Response> {
	const username = env.USERNAME || 'hato810424';
	const token = env.GITHUB_TOKEN as string | undefined;
	if (!token) {
		return new Response('GITHUB_TOKEN is not configured', { status: 503 });
	}
	const url = new URL(request.url);
	const utcOffset = parseUtcOffset(url.searchParams.get('utcOffset') ?? undefined);
	const svg = await buildCardSvg(username, token, utcOffset);
	return buildBypassCardResponse(svg);
}

type CtxExports = ExecutionContext & {
	exports?: {
		CachedCard: {
			fetch: (req: Request) => Promise<Response>;
			invalidateCache: () => Promise<void>;
		};
	};
};

export default {
	async fetch(request: Request, env: Cloudflare.Env, ctx: CtxExports): Promise<Response> {
		const url = new URL(request.url);

		if (
			url.pathname === '/api/debug' ||
			(isCardPath(url.pathname) && isDebugFlag(url.searchParams.get('debug')))
		) {
			const username = env.USERNAME || 'hato810424';
			const token = env.GITHUB_TOKEN as string | undefined;
			if (!token) {
				return new Response('GITHUB_TOKEN is not configured', { status: 503 });
			}
			const utcOffset = parseUtcOffset(url.searchParams.get('utcOffset') ?? undefined);
			const report = await fetchDebugReport(username, token, utcOffset);
			return Response.json(report, {
				headers: {
					'Cache-Control': UNCACHEABLE_CONTROL,
				},
			});
		}

		if (isCardPath(url.pathname)) {
			if (url.searchParams.get('nocache') === '1') {
				return fetchLiveBypass(request, env);
			}
			const cached = ctx.exports?.CachedCard;
			if (!cached) {
				return fetchLiveBypass(request, env);
			}
			try {
				const res = await cached.fetch(request);
				return annotateEdgeResponse(res);
			} catch (err) {
				const message = err instanceof Error ? err.message : 'Failed to render card';
				return new Response(message, { status: 502 });
			}
		}

		return app.fetch(request, env, ctx);
	},

	async scheduled(_controller: ScheduledController, _env: Cloudflare.Env, ctx: CtxExports) {
		const cached = ctx.exports?.CachedCard;
		if (!cached) {
			console.error('[profile-card] scheduled: CachedCard export unavailable');
			return;
		}
		ctx.waitUntil(
			(async () => {
				await cached.invalidateCache();
				const warm = new Request('https://profile-card.hato810424.workers.dev/', {
					method: 'GET',
					headers: { [WARM_BYPASS_HEADER]: '1' },
				});
				await cached.fetch(warm);
			})(),
		);
	},
};