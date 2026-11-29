import {
	bucketHourLocal,
} from '../card/charts.ts';
import {
	formatCompactCount,
	formatJoinedAgo,
	pctOfTop5,
	relativeTime,
} from '../card/format.ts';
import { maskAndGroupActivity } from '../card/activity.ts';
import type { ActivityItem, CardData, LanguageSlice, MonthlyPoint } from '../card/types.ts';
import { githubGraphql, githubRest, type GraphQLResponse } from './client.ts';

const CORE_QUERY = `
query ProfileCardCore($login: String!) {
  user(login: $login) {
    login
    name
    createdAt
    location
    id
    repositories(isFork: false, ownerAffiliations: OWNER) {
      totalCount
    }
    contributionsCollection {
      contributionYears
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
          }
        }
      }
      commitContributionsByRepository(maxRepositories: 100) {
        repository {
          primaryLanguage { name color }
          isPrivate
          name
        }
        contributions { totalCount }
      }
    }
  }
}
`;

const PRODUCTIVE_QUERY = `
query ProductiveTime($login: String!, $userId: ID!, $until: GitTimestamp!, $since: GitTimestamp!) {
  user(login: $login) {
    contributionsCollection(from: $since, to: $until) {
      commitContributionsByRepository(maxRepositories: 50) {
        repository {
          defaultBranchRef {
            target {
              ... on Commit {
                history(first: 50, since: $since, until: $until, author: { id: $userId }) {
                  edges {
                    node { committedDate }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
`;

interface CoreUser {
	login?: string;
	name?: string | null;
	createdAt?: string;
	location?: string | null;
	id?: string;
	repositories?: { totalCount: number };
	contributionsCollection?: {
		contributionYears: number[];
		contributionCalendar: {
			totalContributions: number;
			weeks: Array<{
				contributionDays: Array<{ contributionCount: number; date: string }>;
			}>;
		};
		commitContributionsByRepository: Array<{
			repository: {
				primaryLanguage: { name: string; color: string } | null;
				isPrivate: boolean;
				name: string;
			};
			contributions: { totalCount: number };
		}>;
	};
}

interface GithubEvent {
	type: string;
	created_at: string;
	repo: { name: string };
	public: boolean;
	payload: {
		commits?: Array<{ message: string }>;
		action?: string;
		pull_request?: { title: string; merged?: boolean };
	};
}

function partialCoreFromResponse(json: GraphQLResponse<{ user: CoreUser | null }>): CoreUser {
	const user = json.data?.user ?? {};
	// If GraphQL returns field-level errors, still use partial data
	return user;
}

function buildYearTotalsQuery(years: number[]): string {
	const fragments = years
		.map(
			(y) => `
    y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
      contributionCalendar { totalContributions }
    }`,
		)
		.join('');
	return `query YearTotals($login: String!) { user(login: $login) { ${fragments} } }`;
}

async function sumAllContributionYears(
	login: string,
	years: number[],
	token: string,
	fallbackLastYear: number,
): Promise<number> {
	if (years.length === 0) return fallbackLastYear;
	const bounded = years.slice(0, 30);
	const query = buildYearTotalsQuery(bounded);
	const res = await githubGraphql<Record<string, unknown>>(token, query, { login });
	const user = res.data as Record<string, { contributionCalendar: { totalContributions: number } }> | undefined;
	if (!user) return fallbackLastYear;
	let sum = 0;
	for (const y of bounded) {
		const block = user[`y${y}`];
		if (block?.contributionCalendar?.totalContributions != null) {
			sum += block.contributionCalendar.totalContributions;
		}
	}
	return sum || fallbackLastYear;
}

function aggregateMonthly(days: Array<{ date: string; contributionCount: number }>): MonthlyPoint[] {
	const byMonth = new Map<string, number>();
	for (const d of days) {
		const dt = new Date(d.date);
		const key = `${String(dt.getUTCFullYear()).slice(-2)}/${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
		byMonth.set(key, (byMonth.get(key) ?? 0) + d.contributionCount);
	}
	const sorted = [...byMonth.entries()].sort((a, b) => {
		const [ay, am] = a[0].split('/').map(Number);
		const [by, bm] = b[0].split('/').map(Number);
		return ay !== by ? ay - by : am - bm;
	});
	return sorted.map(([label, count]) => ({ label, count }));
}

function buildLanguages(
	repos: CoreUser['contributionsCollection'] extends infer C
		? C extends { commitContributionsByRepository: infer R }
			? R
			: never
		: never,
	exclude: string[] = [],
): LanguageSlice[] {
	const map = new Map<string, { name: string; color: string; count: number }>();
	for (const node of repos ?? []) {
		const lang = node.repository.primaryLanguage;
		if (!lang) continue;
		if (exclude.includes(lang.name.toLowerCase())) continue;
		const prev = map.get(lang.name);
		if (prev) prev.count += node.contributions.totalCount;
		else map.set(lang.name, { name: lang.name, color: lang.color || '#586e75', count: node.contributions.totalCount });
	}
	const sorted = [...map.values()].sort((a, b) => b.count - a.count);
	const top5 = sorted.slice(0, 5);
	const top5Total = top5.reduce((s, l) => s + l.count, 0);
	return top5.map((l) => ({
		name: l.name,
		color: l.color,
		count: l.count,
		pct: pctOfTop5(l.count, top5Total),
	}));
}

function repoShortName(fullName: string): string {
	const i = fullName.indexOf('/');
	return i >= 0 ? fullName.slice(i + 1) : fullName;
}

function isPrivateRepoName(repoFull: string, isPublicEvent: boolean): boolean {
	if (!isPublicEvent) return true;
	return false;
}

async function fetchRecentActivity(
	username: string,
	token: string,
	now: Date,
): Promise<ActivityItem[]> {
	const events = await githubRest<GithubEvent[]>(
		token,
		`/users/${encodeURIComponent(username)}/events?per_page=100`,
	);

	const items: ActivityItem[] = [];

	for (const ev of events) {
		const repoFull = ev.repo?.name ?? '';
		const isPrivate = isPrivateRepoName(repoFull, ev.public);

		if (ev.type === 'PushEvent') {
			const commits = ev.payload?.commits ?? [];
			const message = commits.length > 0 ? commits[commits.length - 1].message.split('\n')[0].trim() : 'Pushed commits';
			items.push({
				kind: 'commit',
				repo: repoShortName(repoFull),
				title: message,
				when: relativeTime(ev.created_at, now),
				isPrivate,
				occurredAt: ev.created_at,
			});
		} else if (ev.type === 'PullRequestEvent') {
			const action = ev.payload?.action;
			if (action !== 'opened' && action !== 'closed') continue;
			const pr = ev.payload?.pull_request;
			if (!pr) continue;
			if (action === 'closed' && !pr.merged) continue;
			const title = pr.title?.trim() || 'Pull request';
			items.push({
				kind: 'pull_request',
				repo: repoShortName(repoFull),
				title,
				when: relativeTime(ev.created_at, now),
				isPrivate,
				occurredAt: ev.created_at,
			});
		}
	}

	return maskAndGroupActivity(items);
}

async function fetchHourlyCommits(
	login: string,
	userId: string,
	token: string,
	utcOffset: number,
	since: string,
	until: string,
): Promise<number[]> {
	const chart = new Array(24).fill(0) as number[];
	try {
		const res = await githubGraphql<{
			user: {
				contributionsCollection: {
					commitContributionsByRepository: Array<{
						repository: {
							defaultBranchRef: {
								target: {
									history: { edges: Array<{ node: { committedDate: string } }> };
								};
							} | null;
						};
					}>;
				};
			};
		}>(token, PRODUCTIVE_QUERY, { login, userId, since, until });

		const repos = res.data?.user?.contributionsCollection?.commitContributionsByRepository ?? [];
		for (const node of repos) {
			const history = node.repository.defaultBranchRef?.target?.history?.edges ?? [];
			for (const edge of history) {
				const d = new Date(edge.node.committedDate);
				const h = bucketHourLocal(d.getUTCHours(), utcOffset);
				chart[h] += 1;
			}
		}
	} catch {
		// productive time is optional; render empty chart
	}
	return chart;
}

export async function fetchCardData(
	login: string,
	token: string,
	utcOffset: number,
): Promise<CardData> {
	const now = new Date();
	const since = new Date(now);
	since.setFullYear(since.getFullYear() - 1);

	const coreRes = await githubGraphql<{ user: CoreUser | null }>(token, CORE_QUERY, { login });
	const user = partialCoreFromResponse(coreRes);

	if (!user.login && !user.id && coreRes.errors?.length) {
		const fatal = coreRes.errors.find((e) => e.type !== 'FORBIDDEN');
		throw new Error(fatal?.message ?? coreRes.errors[0]?.message ?? 'GraphQL failed');
	}
	if (!user.login && !login) {
		throw new Error('User not found');
	}

	const calendar = user.contributionsCollection?.contributionCalendar;
	const days =
		user.contributionsCollection?.contributionCalendar.weeks.flatMap((w) => w.contributionDays) ?? [];

	const years = user.contributionsCollection?.contributionYears ?? [];
	const lastYearTotal = calendar?.totalContributions ?? 0;
	const totalAll = await sumAllContributionYears(login, years, token, lastYearTotal);

	const languages = buildLanguages(user.contributionsCollection?.commitContributionsByRepository ?? []);

	const userId = user.id;
	let hourly = new Array(24).fill(0) as number[];
	if (userId) {
		hourly = await fetchHourlyCommits(
			login,
			userId,
			token,
			utcOffset,
			since.toISOString(),
			now.toISOString(),
		);
	}

	let recentActivity: ActivityItem[] = [];
	try {
		recentActivity = await fetchRecentActivity(login, token, now);
	} catch {
		recentActivity = [];
	}

	const createdAt = user.createdAt ?? now.toISOString();
	const joinedYear = new Date(createdAt).getFullYear();

	return {
		login: user.login ?? login,
		displayName: user.name ?? null,
		totalContributionsLabel: formatCompactCount(totalAll),
		ownedRepos: user.repositories?.totalCount ?? 0,
		joinedYear,
		joinedAgo: formatJoinedAgo(createdAt, now),
		location: user.location ?? null,
		contributionsLastYear: lastYearTotal,
		monthly: aggregateMonthly(days),
		hourly,
		utcOffset,
		languages,
		recentActivity,
	};
}