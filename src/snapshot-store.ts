const SNAPSHOT_CACHE = 'profile-card-snapshot-v1';

export function snapshotCacheUrl(username: string, utcOffset: number, generation: string): string {
	return `https://snapshot.local/${encodeURIComponent(generation)}/${encodeURIComponent(username)}/utc${utcOffset}`;
}

export async function readSnapshotSvg(
	username: string,
	utcOffset: number,
	generation: string,
): Promise<string | null> {
	try {
		const cache = await caches.open(SNAPSHOT_CACHE);
		const hit = await cache.match(snapshotCacheUrl(username, utcOffset, generation));
		return hit ? hit.text() : null;
	} catch {
		return null;
	}
}

export async function writeSnapshotSvg(
	username: string,
	utcOffset: number,
	generation: string,
	svg: string,
): Promise<void> {
	try {
		const cache = await caches.open(SNAPSHOT_CACHE);
		const url = snapshotCacheUrl(username, utcOffset, generation);
		await cache.put(
			url,
			new Response(svg, {
				headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' },
			}),
		);
	} catch {
		// ignore in tests / missing caches API
	}
}