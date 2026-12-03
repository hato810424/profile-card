import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from '../src/github/client.ts';
import { fetchRecentActivity } from '../src/github/fetch-card-data.ts';

describe('fetchRecentActivity pagination', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches another events page when the first page groups to fewer than five rows', async () => {
		const rest = vi.spyOn(client, 'githubRest');
		const pr = (n: number, at: string) => ({
			type: 'PullRequestEvent' as const,
			created_at: at,
			repo: { name: 'hato810424/profile-card' },
			public: true,
			payload: {
				action: 'opened' as const,
				pull_request: { number: n, title: `PR ${n}` },
			},
		});
		const push = (repo: string, at: string) => ({
			type: 'PushEvent' as const,
			created_at: at,
			repo: { name: `hato810424/${repo}` },
			public: true,
			payload: { commits: [{ message: `push ${repo}` }] },
		});

		rest.mockResolvedValueOnce([
			pr(3, '2025-12-03T10:00:00Z'),
			pr(2, '2025-12-03T09:00:00Z'),
			pr(1, '2025-12-03T08:00:00Z'),
		]);
		rest.mockResolvedValueOnce([
			push('quickmail', '2025-12-02T10:00:00Z'),
			push('whoami', '2025-12-02T09:00:00Z'),
			push('misc-a', '2025-12-02T08:00:00Z'),
			push('misc-b', '2025-12-02T07:00:00Z'),
		]);

		const items = await fetchRecentActivity('hato810424', 'token', new Date('2025-12-03T12:00:00Z'));
		expect(rest).toHaveBeenCalledTimes(2);
		expect(items).toHaveLength(5);
		expect(items[0].kind).toBe('pull_request');
		expect(items[0].pullRequestCount).toBe(3);
	});
});