import { Hono } from 'hono';
import type { Context } from 'hono';
import { serveCachedCard, warmCardCacheScheduled } from './card-cache.ts';
import { svgResponse } from './cache.ts';
import { fetchDebugReport } from './github/fetch-card-data.ts';

type AppContext = Context<{ Bindings: Cloudflare.Env }>;

const app = new Hono<{ Bindings: Cloudflare.Env }>();

function parseUtcOffset(raw: string | undefined): number {
	if (raw == null || raw === '') return 9;
	const n = Number(raw);
	if (!Number.isFinite(n) || n < -14 || n > 14) return 9;
	return Math.trunc(n);
}

function isDebugFlag(raw: string | undefined): boolean {
	return raw === '1' || raw === 'true';
}

async function buildCard(c: AppContext) {
	const username = c.env.USERNAME || 'hato810424';
	const token = c.env.GITHUB_TOKEN as string | undefined;
	if (!token) {
		return new Response('GITHUB_TOKEN is not configured', { status: 503 });
	}
	const utcOffset = parseUtcOffset(c.req.query('utcOffset'));

	if (isDebugFlag(c.req.query('debug'))) {
		const report = await fetchDebugReport(username, token, utcOffset);
		return Response.json(report, {
			headers: { 'Cache-Control': 'no-store' },
		});
	}

	const bypassCache = c.req.query('nocache') === '1';

	try {
		const { svg, hit } = await serveCachedCard({
			env: c.env,
			username,
			token,
			utcOffset,
			bypass: bypassCache,
			waitUntil: (p) => c.executionCtx.waitUntil(p),
		});
		return svgResponse(svg, { 'X-Profile-Card-Cache': hit });
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to render card';
		return new Response(message, { status: 502 });
	}
}

app.get('/', (c) => buildCard(c));
app.get('/api/card', (c) => buildCard(c));
app.get('/api/debug', async (c) => {
	const username = c.env.USERNAME || 'hato810424';
	const token = c.env.GITHUB_TOKEN as string | undefined;
	if (!token) {
		return c.json({ error: 'GITHUB_TOKEN is not configured' }, 503);
	}
	const utcOffset = parseUtcOffset(c.req.query('utcOffset'));
	const report = await fetchDebugReport(username, token, utcOffset);
	return c.json(report, 200, { 'Cache-Control': 'no-store' });
});

const worker = {
	fetch: app.fetch,
	async scheduled(
		_controller: ScheduledController,
		env: Cloudflare.Env,
		ctx: ExecutionContext,
	) {
		ctx.waitUntil(warmCardCacheScheduled(env, (p) => ctx.waitUntil(p)));
	},
};

export default worker;