import {
	PRIVATE_COMMIT_LABEL,
	PRIVATE_PR_LABEL,
	PRIVATE_REPO_LABEL,
	maskActivityItem,
} from './private.ts';
import type { ActivityItem } from './types.ts';

export const ACTIVITY_DISPLAY_ROWS = 5;

function sameActivityGroup(a: ActivityItem, b: ActivityItem): boolean {
	return (
		a.kind === b.kind &&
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
 * Merge consecutive rows of the same kind, repo, and privacy (newest first).
 * Commits and pull requests are never merged with each other.
 */
export function groupConsecutiveActivity(items: ActivityItem[]): ActivityItem[] {
	const out: ActivityItem[] = [];
	let i = 0;
	while (i < items.length) {
		const cur = items[i];
		let j = i + 1;
		while (j < items.length && sameActivityGroup(cur, items[j])) {
			j += 1;
		}
		const count = j - i;
		if (cur.kind === 'pull_request') {
			out.push({ ...cur, pullRequestCount: count });
		} else {
			out.push({ ...cur, commitCount: count });
		}
		i = j;
	}
	return out;
}

/** @deprecated Use {@link groupConsecutiveActivity}; name kept for older imports/tests. */
export const groupConsecutiveCommits = groupConsecutiveActivity;

/** Row count after sorting and grouping (before masking / display cap). */
export function groupedActivityRowCount(items: ActivityItem[]): number {
	return groupConsecutiveActivity(sortActivityNewestFirst(items)).length;
}

/** Text after the repository name (middle segment of the row). */
export function activityDetailText(item: ActivityItem): string {
	if (item.isPrivate) {
		if (item.kind === 'pull_request') {
			const n = item.pullRequestCount ?? 1;
			if (n > 1) return `${n} pull requests`;
			return PRIVATE_PR_LABEL;
		}
		const n = item.commitCount ?? 1;
		if (n > 1) return `${n} commits to a private repository`;
		return PRIVATE_COMMIT_LABEL;
	}
	if (item.kind === 'pull_request') {
		const n = item.pullRequestCount ?? 1;
		if (n > 1) return `${n} pull requests · ${item.title}`;
		return item.title;
	}
	const n = item.commitCount ?? 1;
	if (n > 1) return `${n} commits · ${item.title}`;
	return item.title;
}

export function maskAndGroupActivity(
	items: ActivityItem[],
	maxRows: number = ACTIVITY_DISPLAY_ROWS,
): ActivityItem[] {
	const sorted = sortActivityNewestFirst(items);
	const grouped = groupConsecutiveActivity(sorted);
	return grouped.slice(0, maxRows).map((item) => maskActivityItem(item));
}

/** Masked repo label for display (after masking). */
export function activityRepoLabel(item: ActivityItem): string {
	return item.isPrivate ? PRIVATE_REPO_LABEL : item.repo;
}