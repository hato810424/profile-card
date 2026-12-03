import { describe, expect, it } from 'vitest';
import {
	activityDetailText,
	groupConsecutiveCommits,
	maskAndGroupActivity,
	sortActivityNewestFirst,
} from '../src/card/activity.ts';
import { PRIVATE_COMMIT_LABEL, PRIVATE_PR_LABEL, PRIVATE_REPO_LABEL } from '../src/card/private.ts';
import type { ActivityItem } from '../src/card/types.ts';
import { renderProfileCard } from '../src/card/render.ts';

function commit(
	repo: string,
	title: string,
	occurredAt: string,
	isPrivate = false,
): ActivityItem {
	return {
		kind: 'commit',
		repo,
		title,
		when: 'recent',
		isPrivate,
		occurredAt,
	};
}

function pr(repo: string, title: string, occurredAt: string, isPrivate = false): ActivityItem {
	return {
		kind: 'pull_request',
		repo,
		title,
		when: 'recent',
		isPrivate,
		occurredAt,
	};
}

describe('groupConsecutiveCommits', () => {
	it('merges consecutive commits to the same public repo', () => {
		const items = [
			commit('quickmail', 'latest message', '2025-11-01'),
			commit('quickmail', 'older', '2025-10-31'),
			commit('quickmail', 'oldest', '2025-10-30'),
			commit('whoami', 'other', '2025-10-29'),
		];
		const grouped = groupConsecutiveCommits(items);
		expect(grouped).toHaveLength(2);
		expect(grouped[0].repo).toBe('quickmail');
		expect(grouped[0].commitCount).toBe(3);
		expect(grouped[0].title).toBe('latest message');
		expect(grouped[0].occurredAt).toBe('2025-11-01');
		expect(grouped[1].repo).toBe('whoami');
		expect(grouped[1].commitCount).toBe(1);
	});

	it('does not merge commits separated by a pull request', () => {
		const items = [
			commit('quickmail', 'a', '3'),
			pr('quickmail', 'PR title', '2'),
			commit('quickmail', 'b', '1'),
		];
		const grouped = groupConsecutiveCommits(items);
		expect(grouped).toHaveLength(3);
		expect(grouped[0].commitCount).toBe(1);
		expect(grouped[2].commitCount).toBe(1);
	});

	it('does not merge commits when privacy differs', () => {
		const items = [
			commit('acme', 'x', '2', true),
			commit('acme', 'y', '1', false),
		];
		const grouped = groupConsecutiveCommits(items);
		expect(grouped).toHaveLength(2);
		expect(grouped[0].commitCount).toBe(1);
		expect(grouped[1].commitCount).toBe(1);
	});

	it('sorts by occurredAt before grouping', () => {
		const items = [
			commit('old', 'a', '2020-01-01T00:00:00Z'),
			commit('new', 'b', '2025-01-01T00:00:00Z'),
		];
		const sorted = sortActivityNewestFirst(items);
		expect(sorted[0].repo).toBe('new');
		const grouped = maskAndGroupActivity(items);
		expect(grouped[0].repo).toBe('new');
	});

	it('returns at most five rows for display after grouping', () => {
		const items = Array.from({ length: 8 }, (_, i) =>
			commit(`repo-${i}`, `msg-${i}`, String(i)),
		);
		const masked = maskAndGroupActivity(items);
		expect(masked).toHaveLength(5);
		expect(groupConsecutiveCommits(items)).toHaveLength(8);
	});

	it('formats public multi-commit detail', () => {
		const item: ActivityItem = {
			...commit('quickmail', 'Merge origin/main', '1'),
			commitCount: 3,
		};
		expect(activityDetailText(item)).toBe('3 commits · Merge origin/main');
	});

	it('formats private grouped rows without leaking titles', () => {
		const raw = [
			commit('secret', 'leaked', '3', true),
			commit('secret', 'also leaked', '2', true),
		];
		const masked = maskAndGroupActivity(raw);
		expect(masked).toHaveLength(1);
		expect(masked[0].repo).toBe(PRIVATE_REPO_LABEL);
		expect(activityDetailText(masked[0])).toBe('2 commits to a private repository');
		expect(masked[0].title).not.toContain('leaked');

		const svg = renderProfileCard({
			login: 'user',
			displayName: null,
			totalContributionsLabel: '1',
			ownedRepos: 1,
			joinedYear: 2020,
			joinedAgo: '1 year',
			location: null,
			contributionsLastYear: 1,
			monthly: [{ label: '26/01', count: 1 }],
			hourly: new Array(24).fill(0),
			utcOffset: 9,
			languages: [],
			recentActivity: masked,
		});
		expect(svg).toContain('act-title-private');
		expect(svg).toContain('2 commits to a private repository');
		expect(svg).not.toContain('leaked');
	});

	it('keeps single private commit label', () => {
		const [masked] = maskAndGroupActivity([commit('secret', 'x', '1', true)]);
		expect(activityDetailText(masked)).toBe(PRIVATE_COMMIT_LABEL);
	});

	it('merges consecutive pull requests for the same public repo', () => {
		const items = [
			pr('profile-card', 'Latest PR', '2025-11-28T12:00:00Z'),
			pr('profile-card', 'Middle PR', '2025-11-27T12:00:00Z'),
			pr('profile-card', 'Oldest PR', '2025-11-26T12:00:00Z'),
			commit('other', 'c', '2025-11-25T12:00:00Z'),
		];
		const grouped = groupConsecutiveCommits(items);
		expect(grouped).toHaveLength(2);
		expect(grouped[0].kind).toBe('pull_request');
		expect(grouped[0].pullRequestCount).toBe(3);
		expect(grouped[0].title).toBe('Latest PR');
		expect(activityDetailText(grouped[0])).toBe('3 pull requests · Latest PR');
	});

	it('still fills five display rows when three PRs collapse to one group', () => {
		const items = [
			pr('secret', 'a', '10', true),
			pr('secret', 'b', '9', true),
			pr('secret', 'c', '8', true),
			commit('alpha', 'm1', '7'),
			commit('beta', 'm2', '6'),
			commit('gamma', 'm3', '5'),
			commit('delta', 'm4', '4'),
			commit('epsilon', 'm5', '3'),
		];
		const masked = maskAndGroupActivity(items);
		expect(masked).toHaveLength(5);
		expect(masked[0].pullRequestCount).toBe(3);
		expect(activityDetailText(masked[0])).toBe('3 pull requests');
	});

	it('does not merge PRs separated by a commit', () => {
		const items = [
			pr('profile-card', 'pr2', '3'),
			commit('profile-card', 'c', '2'),
			pr('profile-card', 'pr1', '1'),
		];
		const grouped = groupConsecutiveCommits(items);
		expect(grouped).toHaveLength(3);
		expect(grouped.every((r) =>
			r.kind === 'pull_request'
				? (r.pullRequestCount ?? 1) === 1
				: (r.commitCount ?? 1) === 1,
		)).toBe(true);
	});

	it('groups private PRs without leaking titles', () => {
		const items = [
			pr('secret', 'leaked-A', '3', true),
			pr('secret', 'leaked-B', '2', true),
		];
		const masked = maskAndGroupActivity(items);
		expect(masked).toHaveLength(1);
		expect(masked[0].pullRequestCount).toBe(2);
		expect(activityDetailText(masked[0])).toBe('2 pull requests');
		expect(masked[0].title).not.toContain('leaked');
	});
});