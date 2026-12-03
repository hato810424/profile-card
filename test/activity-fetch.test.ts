import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRecentActivity } from '../src/github/fetch-card-data.ts';
import * as client from '../src/github/client.ts';
import { PRIVATE_PR_LABEL } from '../src/card/private.ts';

describe('fetchRecentActivity PR titles', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('fetches title from REST when event payload omits pull_request.title', async () => {
		const rest = vi.spyOn(client, 'githubRest');
		rest.mockImplementation(async (_token, path) => {
			if (String(path).includes('/events')) {
				if (String(path).includes('page=2')) return [];
				return [
					{
						type: 'PullRequestEvent',
						created_at: '2025-11-28T12:00:00Z',
						repo: { name: 'hato810424/profile-card' },
						public: true,
						payload: {
							action: 'opened',
							pull_request: { number: 2, merged: false },
						},
					},
				];
			}
			return { title: 'Fix all-time contributions total' };
		});

		const items = await fetchRecentActivity('hato810424', 'token', new Date('2025-11-29T00:00:00Z'));
		expect(items).toHaveLength(1);
		expect(items[0].kind).toBe('pull_request');
		expect(items[0].repo).toBe('profile-card');
		expect(items[0].title).toBe('Fix all-time contributions total');
	});

	it('masks private PR title without REST lookup', async () => {
		vi.spyOn(client, 'githubRest').mockImplementation(async (_token, path) => {
			if (String(path).includes('page=2')) return [];
			return [
				{
					type: 'PullRequestEvent',
					created_at: '2025-11-28T12:00:00Z',
					repo: { name: 'hato810424/secret-repo' },
					public: false,
					payload: {
						action: 'opened',
						pull_request: { number: 1, title: 'Secret PR' },
					},
				},
			];
		});

		const items = await fetchRecentActivity('hato810424', 'token', new Date('2025-11-29T00:00:00Z'));
		expect(items[0].title).toBe(PRIVATE_PR_LABEL);
	});
});