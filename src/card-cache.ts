import { CACHE_NAME } from './cache.ts';
import { renderProfileCard } from './card/render.ts';
import { fetchCardData } from './github/fetch-card-data.ts';

/** Stale age: cron and background refresh run on this interval. */
export const CARD_STALE_MS = 30 * 60 * 1000;

export type CardCacheHit = 'kv-hit' | 'kv-stale' | 'miss' | 'BYPASS' | 'workers-hit';

export interface CardCacheRecord {
	svg: string;
	builtAt: number;
}

export interface CardCacheEnv {
	CARD_CACHE?: KVNamespace;
	GITHUB_TOKEN?: string;
	USERNAME?: string;
	CACHE_GENERATION?: string;
}

export function cardKvKey(cacheGeneration: string, username: string, utcOffset: number): string {
	return `svg:g${cacheGeneration}:${username}:utc${utcOffset}`;
}

export function workersCacheKey(cacheGeneration: string, username: string, utcOffset: number): string {
	return `card-g${cacheGeneration}-${username}-utc${utcOffset}`;
}

export function isCardCacheStale(builtAt: number, now: number, staleMs = CARD_STALE_MS): boolean {
	return now - builtAt >= staleMs;
}

export async function renderCardSvg(
	username: string,
	token: string,
	utcOffset: number,
): Promise<string> {
	const data = await fetchCardData(username, token, utcOffset);
	return renderProfileCard(data);
}

async function putWorkersLayer(
	cacheKey: string,
	svg: string,
	waitUntil: (p: Promise<unknown>) => void,
): Promise<void> {
	let cache: Cache;
	try {
		cache = await caches.open(CACHE_NAME);
	} catch {
		return;
	}
	const url = new URL(`https://cache.local/${encodeURIComponent(cacheKey)}`);
	const response = new Response(svg, {
		headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
	});
	waitUntil(cache.put(url, response));
}

async function readWorkersLayer(cacheKey: string): Promise<string | null> {
	let cache: Cache;
	try {
		cache = await caches.open(CACHE_NAME);
	} catch {
		return null;
	}
	const url = new URL(`https://cache.local/${encodeURIComponent(cacheKey)}`);
	const hit = await cache.match(url);
	return hit ? hit.text() : null;
}

export async function refreshCardCache(
	env: CardCacheEnv,
	username: string,
	token: string,
	utcOffset: number,
	cacheGeneration: string,
	waitUntil: (p: Promise<unknown>) => void,
): Promise<string> {
	const svg = await renderCardSvg(username, token, utcOffset);
	const record: CardCacheRecord = { svg, builtAt: Date.now() };
	const kvKey = cardKvKey(cacheGeneration, username, utcOffset);
	const edgeKey = workersCacheKey(cacheGeneration, username, utcOffset);

	if (env.CARD_CACHE) {
		await env.CARD_CACHE.put(kvKey, JSON.stringify(record));
	}
	await putWorkersLayer(edgeKey, svg, waitUntil);
	return svg;
}

export interface ServeCardOptions {
	env: CardCacheEnv;
	username: string;
	token: string;
	utcOffset: number;
	bypass: boolean;
	waitUntil: (p: Promise<unknown>) => void;
	now?: number;
}

export async function serveCachedCard(
	options: ServeCardOptions,
): Promise<{ svg: string; hit: CardCacheHit }> {
	const { env, username, token, utcOffset, bypass, waitUntil } = options;
	const now = options.now ?? Date.now();
	const cacheGeneration = env.CACHE_GENERATION ?? '2';

	if (bypass) {
		const svg = await renderCardSvg(username, token, utcOffset);
		return { svg, hit: 'BYPASS' };
	}

	const edgeKey = workersCacheKey(cacheGeneration, username, utcOffset);
	const edgeHit = await readWorkersLayer(edgeKey);
	if (edgeHit) {
		return { svg: edgeHit, hit: 'workers-hit' };
	}

	const kv = env.CARD_CACHE;
	const kvKey = cardKvKey(cacheGeneration, username, utcOffset);

	if (kv) {
		const raw = await kv.get(kvKey);
		if (raw) {
			const record = JSON.parse(raw) as CardCacheRecord;
			if (!isCardCacheStale(record.builtAt, now)) {
				waitUntil(putWorkersLayer(edgeKey, record.svg, waitUntil));
				return { svg: record.svg, hit: 'kv-hit' };
			}
			waitUntil(refreshCardCache(env, username, token, utcOffset, cacheGeneration, waitUntil));
			return { svg: record.svg, hit: 'kv-stale' };
		}
	}

	const svg = await refreshCardCache(env, username, token, utcOffset, cacheGeneration, waitUntil);
	return { svg, hit: 'miss' };
}

export async function warmCardCacheScheduled(
	env: CardCacheEnv,
	waitUntil: (p: Promise<unknown>) => void,
): Promise<void> {
	const token = env.GITHUB_TOKEN;
	if (!token) {
		console.error('[profile-card] scheduled: missing GITHUB_TOKEN');
		return;
	}
	const username = env.USERNAME || 'hato810424';
	const cacheGeneration = env.CACHE_GENERATION ?? '2';
	await refreshCardCache(env, username, token, 9, cacheGeneration, waitUntil);
}