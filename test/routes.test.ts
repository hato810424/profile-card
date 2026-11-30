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

vi.mock('../src/github/fetch-card-data.ts', () => ({
	fetchCardData: vi.fn(async () => cardFixture),
	fetchDebugReport: vi.fn(async () => debugFixture),
	emptyDebugReport: vi.fn(),
	sumAllContributionYears: vi.fn(),
	fetchHourlyCommits: vi.fn(),
}));

const testEnv = {
	USERNAME: 'testuser',
	GITHUB_TOKEN: 'test-token',
	CACHE_GENERATION: '9',
} as Cloudflare.Env;

const executionCtx: ExecutionContext = {
	waitUntil: vi.fn(),
	passThroughOnException: vi.fn(),
};

describe('Worker routes', () => {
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

	function mockExports(svg = '<?xml version="1.0"?><svg></svg>') {
		return {
			CachedCard: {
				fetch: vi.fn(async () =>
					new Response(svg, {
						headers: {
							'Content-Type': 'image/svg+xml; charset=utf-8',
							'Cf-Cache-Status': 'MISS',
						},
					}),
				),
				invalidateCache: vi.fn(async () => {}),
			},
		};
	}

	it('GET / delegates to CachedCard and annotates edge status', async () => {
		const worker = await loadWorker();
		const ctx = { ...executionCtx, exports: mockExports(cardFixture.login) };
		const res = await worker.fetch(
			new Request('http://localhost/'),
			testEnv,
			ctx as ExecutionContext,
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toMatch(/image\/svg\+xml/);
		expect(res.headers.get('X-Profile-Card-Cache')).toBe('edge-miss');
	});

	it('GET /?nocache=1 bypasses cache entrypoint', async () => {
		const worker = await loadWorker();
		const exports = mockExports();
		const ctx = { ...executionCtx, exports };
		const res = await worker.fetch(
			new Request('http://localhost/?nocache=1'),
			testEnv,
			ctx as ExecutionContext,
		);
		expect(res.status).toBe(200);
		expect(res.headers.get('X-Profile-Card-Cache')).toBe('BYPASS');
		expect(exports.CachedCard.fetch).not.toHaveBeenCalled();
	});

	it('GET /?debug=1 returns JSON debug report', async () => {
		const worker = await loadWorker();
		const res = await worker.fetch(new Request('http://localhost/?debug=1'), testEnv, executionCtx);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toMatch(/application\/json/);
		expect(res.headers.get('cache-control')).toBe('private, no-store');
		const json = (await res.json()) as FetchDebugReport;
		expect(json.totalContributionsAllTime).toBe(4524);
	});
});