import { placeholderCardSvg } from './card/placeholder.ts';
import { buildCardSvg, cardResponseHeaders, etagForSvg } from './card-http.ts';
import { PLACEHOLDER_CACHE_CONTROL } from './cache.ts';
import { readSnapshotSvg, writeSnapshotSvg } from './snapshot-store.ts';

/** Hard ceiling for synchronous card generation (GitHub camo ~4s). */
export const RENDER_BUDGET_MS = 2800;

export type RenderSource = 'fresh' | 'snapshot-fallback' | 'placeholder-fast';

export function resolveRenderFallback(
	snapshot: string | null,
	login: string,
): { svg: string; source: Exclude<RenderSource, 'fresh'> } {
	if (snapshot) {
		return { svg: snapshot, source: 'snapshot-fallback' };
	}
	return { svg: placeholderCardSvg(login), source: 'placeholder-fast' };
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SafeRenderOptions {
	username: string;
	token: string;
	utcOffset: number;
	cacheGeneration: string;
	request: Request;
	waitUntil: (p: Promise<unknown>) => void;
	/** Clear Workers Cache after background render so placeholders are not pinned at the edge. */
	onBackgroundComplete?: () => Promise<void>;
	/** Cron warm: allow full render without the camo render budget. */
	skipBudget?: boolean;
}

export async function buildCacheableCardResponseSafe(
	opts: SafeRenderOptions,
): Promise<Response> {
	const {
		username,
		token,
		utcOffset,
		cacheGeneration,
		request,
		waitUntil,
		onBackgroundComplete,
		skipBudget,
	} = opts;

	const renderJob = (async () => {
		const svg = await buildCardSvg(username, token, utcOffset);
		await writeSnapshotSvg(username, utcOffset, cacheGeneration, svg);
		return svg;
	})();

	let svg: string;
	let source: RenderSource;

	try {
		if (skipBudget) {
			svg = await renderJob;
		} else {
			svg = await Promise.race([
				renderJob,
				sleep(RENDER_BUDGET_MS).then(() => Promise.reject(new Error('RENDER_BUDGET'))),
			]);
		}
		source = 'fresh';
	} catch {
		const snapshot = await readSnapshotSvg(username, utcOffset, cacheGeneration);
		const fallback = resolveRenderFallback(snapshot, username);
		svg = fallback.svg;
		source = fallback.source;
		waitUntil(
			renderJob
				.then(async (fresh) => {
					await writeSnapshotSvg(username, utcOffset, cacheGeneration, fresh);
					await onBackgroundComplete?.();
				})
				.catch((err) => console.error('[profile-card] background render failed', err)),
		);
	}

	const etag = etagForSvg(cacheGeneration, svg);

	if (source === 'placeholder-fast') {
		return new Response(svg, {
			headers: {
				'Content-Type': 'image/svg+xml; charset=utf-8',
				'Cache-Control': PLACEHOLDER_CACHE_CONTROL,
				ETag: etag,
				'X-Profile-Card-Cache': source,
			},
		});
	}

	const headers = cardResponseHeaders(cacheGeneration, svg, {
		'X-Profile-Card-Cache': source,
	});

	if (request.headers.get('If-None-Match') === etag) {
		return new Response(null, { status: 304, headers });
	}

	return new Response(svg, { headers });
}