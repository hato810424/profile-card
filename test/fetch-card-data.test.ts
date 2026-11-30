import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyDebugReport, fetchHourlyCommits, sumAllContributionYears } from '../src/github/fetch-card-data.ts';
import * as client from '../src/github/client.ts';

describe('sumAllContributionYears', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('sums yearly calendars from data.user alias fields', async () => {
		vi.spyOn(client, 'githubGraphql').mockResolvedValue({
			data: {
				user: {
					y2020: { contributionCalendar: { totalContributions: 1000 } },
					y2021: { contributionCalendar: { totalContributions: 1500 } },
					y2022: { contributionCalendar: { totalContributions: 2000 } },
				},
			},
		});

		const debug = emptyDebugReport();
		const { total, byYear } = await sumAllContributionYears(
			'testuser',
			[2020, 2021, 2022],
			'token',
			debug,
		);

		expect(total).toBe(4500);
		expect(byYear).toEqual({ 2020: 1000, 2021: 1500, 2022: 2000 });
		expect(debug.yearTotalsSum).toBe(4500);
	});

	it('does not treat data root as user (regression)', async () => {
		vi.spyOn(client, 'githubGraphql').mockResolvedValue({
			data: {
				user: {
					y2024: { contributionCalendar: { totalContributions: 999 } },
				},
			},
		});

		const { total } = await sumAllContributionYears('testuser', [2024], 'token');
		expect(total).toBe(999);
	});
});

describe('fetchHourlyCommits', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('buckets committedDate into local hours (UTC+9)', async () => {
		vi.spyOn(client, 'githubGraphql').mockResolvedValue({
			data: {
				user: {
					contributionsCollection: {
						commitContributionsByRepository: [
							{
								repository: {
									defaultBranchRef: {
										target: {
											history: {
												edges: [
													{ node: { committedDate: '2024-06-01T14:30:00Z' } },
													{ node: { committedDate: '2024-06-02T00:30:00Z' } },
												],
											},
										},
									},
								},
							},
						],
					},
				},
			},
		});

		const debug = emptyDebugReport();
		const chart = await fetchHourlyCommits(
			'testuser',
			'U_1',
			'token',
			9,
			'2023-01-01T00:00:00Z',
			'2025-01-01T00:00:00Z',
			debug,
		);

		// 14:30 UTC + 9h => local hour 23; 00:30 UTC + 9h => local hour 9
		expect(chart[23]).toBe(1);
		expect(chart[9]).toBe(1);
		expect(debug.hourlyCommitCount).toBe(2);
		expect(debug.hourlyReposWithCommits).toBe(1);
	});
});