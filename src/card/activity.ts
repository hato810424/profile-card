import {
	PRIVATE_COMMIT_LABEL,
	PRIVATE_PR_LABEL,
	PRIVATE_REPO_LABEL,
	maskActivityItem,
} from './private.ts';
import type { ActivityItem } from './types.ts';

function sameCommitGroup(a: ActivityItem, b: ActivityItem): boolean {
	return (
		a.kind === 'commit' &&
		b.kind === 'commit' &&
		a.repo === b.repo &&
		a.isPrivate === b.isPrivate
	);
}

export function sortActivityNewestFirst(items: ActivityItem[]): ActivityItem[] {
	return [...items].sort(
		(a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
	);
}

/**
 * Merge consecutive commit rows for the same repository (newest first).
 * Pull requests are never merged. Returns at most `maxRows` rows.
 */
export function groupConsecutiveCommits(
	items: ActivityItem[],
	maxRows = 5,
): ActivityItem[] {
	const out: ActivityItem[] = [];
	let i = 0;
	while (i < items.length && out.length < maxRows) {
		const cur = items[i];
		if (cur.kind === 'pull_request') {
			out.push({ ...cur, commitCount: 1 });
			i += 1;
			continue;
		}

		let j = i + 1;
		while (j < items.length && sameCommitGroup(cur, items[j])) {
			j += 1;
		}
		const count = j - i;
		out.push({
			...cur,
			commitCount: count,
		});
		i = j;
	}
	return out;
}

/** Text after the repository name (middle segment of the row). */
export function activityDetailText(item: ActivityItem): string {
	const n = item.commitCount ?? 1;
	if (item.isPrivate) {
		if (item.kind === 'pull_request') return PRIVATE_PR_LABEL;
		if (n > 1) return `${n} commits to a private repository`;
		return PRIVATE_COMMIT_LABEL;
	}
	if (item.kind === 'pull_request') return item.title;
	if (n > 1) return `${n} commits · ${item.title}`;
	return item.title;
}

export function maskAndGroupActivity(items: ActivityItem[]): ActivityItem[] {
	const sorted = sortActivityNewestFirst(items);
	const grouped = groupConsecutiveCommits(sorted);
	return grouped.map((item) => maskActivityItem(item));
}

/** Masked repo label for display (after masking). */
export function activityRepoLabel(item: ActivityItem): string {
	return item.isPrivate ? PRIVATE_REPO_LABEL : item.repo;
}