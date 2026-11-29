import { Hono } from 'hono';
import { renderProfileCard } from './card/render.ts';
import { getCachedSvg, svgResponse } from './cache.ts';
import { fetchCardData } from './github/fetch-card-data.ts';

const app = new Hono<{ Bindings: Cloudflare.Env }>();

function parseUtcOffset(raw: string | undefined): number {
	if (raw == null || raw === '') return 9;
	const n = Number(raw);
	if (!Number.isFinite(n) || n < -14 || n > 14) return 9;
	return Math.trunc(n);
}

async function buildCard(c: {
	env: Cloudflare.Env & { GITHUB_TOKEN?: string };
	req: { query: (k: string) => string | undefined };
	executionCtx: ExecutionContext;
}) {
	const username = c.env.USERNAME || 'hato810424';
	const token = c.env.GITHUB_TOKEN as string | undefined;
	if (!token) {
		return new Response('GITHUB_TOKEN is not configured', { status: 503 });
	}
	const utcOffset = parseUtcOffset(c.req.query('utcOffset'));
	const cacheKey = `card-${username}-utc${utcOffset}`;

	try {
		const svg = await getCachedSvg(
			cacheKey,
			async () => {
				const data = await fetchCardData(username, token, utcOffset);
				return renderProfileCard(data);
			},
			(p) => c.executionCtx.waitUntil(p),
		);
		return svgResponse(svg);
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to render card';
		// Degrade: try rendering from empty-safe path — for hard failures return plain error
		return new Response(message, { status: 502 });
	}
}

app.get('/', (c) => buildCard(c));
app.get('/api/card', (c) => buildCard(c));

export default app;