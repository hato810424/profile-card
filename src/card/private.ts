import type { ActivityItem } from './types.ts';

export const PRIVATE_REPO_LABEL = 'private repo';
export const PRIVATE_COMMIT_LABEL = 'Committed to a private repository';
export const PRIVATE_PR_LABEL = 'Opened a pull request in a private repository';

export function maskActivityItem(item: ActivityItem): ActivityItem {
	if (!item.isPrivate) {
		return item;
	}
	const count = item.commitCount ?? 1;
	const commitTitle =
		count > 1
			? `${count} commits to a private repository`
			: PRIVATE_COMMIT_LABEL;
	if (item.kind === 'pull_request') {
		const prCount = item.pullRequestCount ?? 1;
		return {
			...item,
			repo: PRIVATE_REPO_LABEL,
			title: prCount > 1 ? `${prCount} pull requests` : PRIVATE_PR_LABEL,
		};
	}
	return {
		...item,
		repo: PRIVATE_REPO_LABEL,
		title: commitTitle,
	};
}

export function maskActivityList(items: ActivityItem[]): ActivityItem[] {
	return items.map(maskActivityItem);
}

/** Strip private repository names from arbitrary strings (defense in depth). */
export function scrubPrivateFromText(text: string, privateRepoNames: Set<string>): string {
	let out = text;
	for (const name of privateRepoNames) {
		if (!name) continue;
		const re = new RegExp(escapeRegExp(name), 'gi');
		out = out.replace(re, PRIVATE_REPO_LABEL);
	}
	return out;
}

function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}