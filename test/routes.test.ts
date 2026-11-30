import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardData } from '../src/card/types.ts';
import type { FetchDebugReport } from '../src/github/fetch-types.ts';

const cardFixture = JSON.parse(
	readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
) as CardData;

const debugFixture: FetchDebugReport = {
	login: 'testuser',
	totalContributionsAllTime: 4524,
	contributionsLastYear: 1463,
	yearsQueried: [2020, 2021, 2022, 2023, 2024, 2025],
	yearTotals: { 2024: 1463 },
	yearTotalsSum: 4524,
	hourlyCommitCount: 1085,
	hourlyReposScanned: 10,
	hourlyReposWithCommits: 8,
	errors: { core: [], yearTotals: [], hourly: [], activity: [] },
};

vi.mock('../src/cache.ts', () => ({
	svgResponse: (svg: string, extra?: Record<string, string>) =>
		new Response(svg, {
			headers: {
				'Content-Type': 'image/svg+xml; charset=utf-8',
				'Cache-Control': 'public, max-age=1800',
				...extra,
			},
		}),
	CACHE_CONTROL: 'public, max-age=1800',
	CACHE_NAME: 'profile-card-v2',
}));

vi.mock('../src/github/fetch-card-data.ts', () => ({
	fetchCardData: vi.fn(async () => cardFixture),
	fetchDebugReport: vi.fn(async () => debugFixture),
	emptyDebugReport: vi.fn(),
	sumAllContributionYears: vi.fn(),
	fetchHourlyCommits: vi.fn(),
}));

class RouteMemoryKv {
	private data = new Map<string, string>();
	async get(key: string) {
		return this.data.get(key) ?? null;
	}
	async put(key: string, value: string) {
		this.data.set(key, value);
	}
}

const routeKv = new RouteMemoryKv();

const testEnv = {
	USERNAME: 'testuser',
	GITHUB_TOKEN: 'test-token',
	CACHE_GENERATION: '2',
	CARD_CACHE: routeKv as unknown as KVNamespace,
} as Cloudflare.Env;

const executionCtx: ExecutionContext = {
	waitUntil: vi.fn(),
	passThroughOnException: vi.fn(),
};

describe('Hono routes', () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	async function loadWorker() {
		const mod = await import('../src/index.ts');
		return mod.default;
	}

	it('GET / returns 200 image/svg+xml', async () => {
		const worker = await loadWorker();
		const res = await worker.fetch(new Request('http://localhost/'), testEnv, executionCtx);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toMatch(/image\/svg\+xml/);
		const body = await res.text();
		expect(body).toContain('<?xml');
		expect(body).toContain(cardFixture.login);
	});

	it('GET /api/card returns 200 image/svg+xml', async () => {
		const worker = await loadWorker();
		const res = await worker.fetch(new Request('http://localhost/api/card'), testEnv, executionCtx);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toMatch(/image\/svg\+xml/);
	});

	it('GET /?debug=1 returns JSON debug report', async () => {
		const worker = await loadWorker();
		const res = await worker.fetch(new Request('http://localhost/?debug=1'), testEnv, executionCtx);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toMatch(/application\/json/);
		const json = (await res.json()) as FetchDebugReport;
		expect(json.totalContributionsAllTime).toBe(4524);
		expect(json.hourlyCommitCount).toBe(1085);
	});
});