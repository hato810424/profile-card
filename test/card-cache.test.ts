import { describe, expect, it, vi, afterEach } from 'vitest';
import {
	CARD_STALE_MS,
	cardKvKey,
	isCardCacheStale,
	serveCachedCard,
	type CardCacheRecord,
} from '../src/card-cache.ts';
import * as fetchModule from '../src/github/fetch-card-data.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CardData } from '../src/card/types.ts';

const fixture = JSON.parse(
	readFileSync(join(process.cwd(), 'fixtures/card-data.json'), 'utf-8'),
) as CardData;

class MemoryKv {
	private data = new Map<string, string>();
	async get(key: string) {
		return this.data.get(key) ?? null;
	}
	async put(key: string, value: string) {
		this.data.set(key, value);
	}
	seed(key: string, record: CardCacheRecord) {
		this.data.set(key, JSON.stringify(record));
	}
}

describe('card KV cache', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('cardKvKey includes generation, user, and offset', () => {
		expect(cardKvKey('7', 'alice', 9)).toBe('svg:g7:alice:utc9');
	});

	it('isCardCacheStale respects threshold', () => {
		const t0 = 1_000_000;
		expect(isCardCacheStale(t0, t0 + CARD_STALE_MS - 1)).toBe(false);
		expect(isCardCacheStale(t0, t0 + CARD_STALE_MS)).toBe(true);
	});

	it('serveCachedCard returns kv-hit without calling GitHub', async () => {
		const kv = new MemoryKv();
		const key = cardKvKey('7', 'testuser', 9);
		kv.seed(key, { svg: '<svg id="cached"/>', builtAt: Date.now() });
		const fetchSpy = vi.spyOn(fetchModule, 'fetchCardData');

		const { svg, hit } = await serveCachedCard({
			env: { CARD_CACHE: kv as unknown as KVNamespace, CACHE_GENERATION: '7' },
			username: 'testuser',
			token: 'token',
			utcOffset: 9,
			bypass: false,
			waitUntil: () => {},
			now: Date.now(),
		});

		expect(hit).toBe('kv-hit');
		expect(svg).toContain('cached');
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('serveCachedCard returns kv-stale and schedules refresh', async () => {
		const kv = new MemoryKv();
		const key = cardKvKey('7', 'testuser', 9);
		const old = Date.now() - CARD_STALE_MS - 1000;
		kv.seed(key, { svg: '<svg id="stale"/>', builtAt: old });
		vi.spyOn(fetchModule, 'fetchCardData').mockResolvedValue(fixture);
		const waits: Promise<unknown>[] = [];

		const { hit } = await serveCachedCard({
			env: { CARD_CACHE: kv as unknown as KVNamespace, CACHE_GENERATION: '7' },
			username: 'testuser',
			token: 'token',
			utcOffset: 9,
			bypass: false,
			waitUntil: (p) => {
				waits.push(p);
			},
			now: Date.now(),
		});

		expect(hit).toBe('kv-stale');
		expect(waits.length).toBeGreaterThan(0);
		await Promise.all(waits);
		const raw = await kv.get(key);
		expect(raw).toBeTruthy();
		const updated = JSON.parse(raw!) as CardCacheRecord;
		expect(updated.builtAt).toBeGreaterThan(old);
	});

	it('serveCachedCard builds synchronously on empty KV (miss)', async () => {
		const kv = new MemoryKv();
		vi.spyOn(fetchModule, 'fetchCardData').mockResolvedValue(fixture);

		const { hit } = await serveCachedCard({
			env: { CARD_CACHE: kv as unknown as KVNamespace, CACHE_GENERATION: '7' },
			username: 'testuser',
			token: 'token',
			utcOffset: 9,
			bypass: false,
			waitUntil: () => {},
		});

		expect(hit).toBe('miss');
		expect(await kv.get(cardKvKey('7', 'testuser', 9))).toBeTruthy();
	});
});