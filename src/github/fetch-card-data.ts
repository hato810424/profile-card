import {
	bucketHourLocal,
} from '../card/charts.ts';
import {
	formatCompactCount,
	formatJoinedAgo,
	pctOfTop5,
	relativeTime,
} from '../card/format.ts';
import {
	ACTIVITY_DISPLAY_ROWS,
	groupedActivityRowCount,
	maskAndGroupActivity,
} from '../card/activity.ts';
import type { ActivityItem, CardData, LanguageSlice, MonthlyPoint } from '../card/types.ts';
import { githubGraphql, githubRest, type GraphQLResponse, type GraphQLError } from './client.ts';
import type { FetchDebugReport } from './fetch-types.ts';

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
      commitContributionsByRepository(maxRepositories: 50) {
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
    contributionsCollection {
      commitContributionsByRepository(maxRepositories: 28) {
        repository {
          defaultBranchRef {
            target {
              ... on Commit {
                history(first: 35, since: $since, until: $until, author: { id: $userId }) {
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
		pull_request?: { title?: string; merged?: boolean; number?: number };
	};
}

function partialCoreFromResponse(json: GraphQLResponse<{ user: CoreUser | null }>): CoreUser {
	const user = json.data?.user ?? {};
	// If GraphQL returns field-level errors, still use partial data
	return user;
}

function logGraphqlErrors(scope: string, errors?: GraphQLError[]) {
	if (!errors?.length) return;
	for (const e of errors) {
		console.error(`[profile-card] ${scope}:`, e.message, e.path?.join('.') ?? '');
	}
}

function contributionYearsForAccount(createdAt: string, reportedYears: number[]): number[] {
	const start = new Date(createdAt).getFullYear();
	const end = new Date().getFullYear();
	const years = new Set<number>(reportedYears);
	for (let y = start; y <= end; y++) years.add(y);
	return [...years].sort((a, b) => a - b);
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

const YEAR_QUERY_CHUNK = 7;

export async function sumAllContributionYears(
	login: string,
	years: number[],
	token: string,
	debug?: FetchDebugReport,
): Promise<{ total: number; byYear: Record<number, number> }> {
	const byYear: Record<number, number> = {};
	if (years.length === 0) return { total: 0, byYear };

	let sum = 0;
	const chunks: number[][] = [];
	for (let i = 0; i < years.length; i += YEAR_QUERY_CHUNK) {
		chunks.push(years.slice(i, i + YEAR_QUERY_CHUNK));
	}

	const chunkResults = await Promise.all(
		chunks.map(async (chunk) => {
			const partial: Record<number, number> = {};
			const query = buildYearTotalsQuery(chunk);
			const res = await githubGraphql<{
				user: Record<string, { contributionCalendar: { totalContributions: number } }> | null;
			}>(token, query, { login }, 6000);
			logGraphqlErrors('yearTotals', res.errors);
			if (res.errors?.length) {
				debug?.errors.yearTotals?.push(...res.errors.map((e) => e.message));
			}
			const userRow = res.data?.user;
			if (userRow) {
				for (const y of chunk) {
					const block = userRow[`y${y}`];
					partial[y] = block?.contributionCalendar?.totalContributions ?? 0;
				}
			}
			return partial;
		}),
	);
	for (const partial of chunkResults) {
		for (const [y, n] of Object.entries(partial)) {
			byYear[Number(y)] = n;
			sum += n;
		}
	}

	if (debug) {
		debug.yearsQueried = years;
		debug.yearTotals = byYear;
		debug.yearTotalsSum = sum;
	}

	return { total: sum, byYear };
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

async function fetchPullRequestTitle(
	token: string,
	repoFull: string,
	number: number,
	cache: Map<string, string>,
): Promise<string | null> {
	const key = `${repoFull}#${number}`;
	const hit = cache.get(key);
	if (hit) return hit;
	try {
		const pr = await githubRest<{ title?: string }>(
			token,
			`/repos/${repoFull}/pulls/${number}`,
		);
		const title = pr.title?.trim() || null;
		if (title) cache.set(key, title);
		return title;
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		console.error('[profile-card] activity: pull title', repoFull, number, msg);
		return null;
	}
}

async function resolvePullRequestTitle(
	token: string,
	repoFull: string,
	pr: { title?: string; number?: number },
	isPrivate: boolean,
	cache: Map<string, string>,
): Promise<string> {
	const embedded = pr.title?.trim();
	if (embedded) return embedded;
	if (isPrivate || pr.number == null) return 'Pull request';
	const fetched = await fetchPullRequestTitle(token, repoFull, pr.number, cache);
	return fetched ?? 'Pull request';
}

const ACTIVITY_EVENTS_PER_PAGE = 100;
const ACTIVITY_EVENTS_MAX_PAGES = 3;

async function appendActivityFromEvents(
	events: GithubEvent[],
	items: ActivityItem[],
	token: string,
	now: Date,
	prTitleCache: Map<string, string>,
): Promise<void> {
	const pending: Promise<void>[] = [];

	for (const ev of events) {
		const repoFull = ev.repo?.name ?? '';
		const isPrivate = isPrivateRepoName(repoFull, ev.public);

		if (ev.type === 'PushEvent') {
			const commits = ev.payload?.commits ?? [];
			const message =
				commits.length > 0 ? commits[commits.length - 1].message.split('\n')[0].trim() : 'Pushed commits';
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
			pending.push(
				(async () => {
					const title = await resolvePullRequestTitle(token, repoFull, pr, isPrivate, prTitleCache);
					items.push({
						kind: 'pull_request',
						repo: repoShortName(repoFull),
						title,
						when: relativeTime(ev.created_at, now),
						isPrivate,
						occurredAt: ev.created_at,
					});
				})(),
			);
		}
	}

	await Promise.all(pending);
}

export async function fetchRecentActivity(
	username: string,
	token: string,
	now: Date,
	debug?: FetchDebugReport,
): Promise<ActivityItem[]> {
	try {
		const items: ActivityItem[] = [];
		const prTitleCache = new Map<string, string>();

		for (let page = 1; page <= ACTIVITY_EVENTS_MAX_PAGES; page += 1) {
			const events = await githubRest<GithubEvent[]>(
				token,
				`/users/${encodeURIComponent(username)}/events?per_page=${ACTIVITY_EVENTS_PER_PAGE}&page=${page}`,
				5000,
			);
			if (events.length === 0) break;

			await appendActivityFromEvents(events, items, token, now, prTitleCache);

			if (groupedActivityRowCount(items) >= ACTIVITY_DISPLAY_ROWS) {
				break;
			}
		}

		return maskAndGroupActivity(items, ACTIVITY_DISPLAY_ROWS);
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		console.error('[profile-card] activity:', msg);
		debug?.errors.activity?.push(msg);
		return [];
	}
}

export async function fetchHourlyCommits(
	login: string,
	userId: string,
	token: string,
	utcOffset: number,
	since: string,
	until: string,
	debug?: FetchDebugReport,
): Promise<number[]> {
	const chart = new Array(24).fill(0) as number[];
	let reposScanned = 0;
	let reposWithCommits = 0;

	const res = await githubGraphql<{
		user: {
			contributionsCollection: {
				commitContributionsByRepository: Array<{
					repository: {
						defaultBranchRef: {
							target: {
								history: { edges: Array<{ node: { committedDate: string } }> | null };
							};
						} | null;
					};
				}>;
			};
		} | null;
	}>(token, PRODUCTIVE_QUERY, { login, userId, since, until });

	logGraphqlErrors('hourly', res.errors);
	if (res.errors?.length) {
		debug?.errors.hourly?.push(...res.errors.map((e) => e.message));
	}

	if (!res.data?.user) {
		console.error('[profile-card] hourly: missing user in GraphQL response');
		debug?.errors.hourly?.push('missing user in GraphQL response');
		return chart;
	}

	const repos = res.data.user.contributionsCollection?.commitContributionsByRepository ?? [];
	for (const node of repos) {
		reposScanned += 1;
		const history = node.repository.defaultBranchRef?.target?.history?.edges ?? [];
		if (history.length > 0) reposWithCommits += 1;
		for (const edge of history) {
			const d = new Date(edge.node.committedDate);
			if (Number.isNaN(d.getTime())) continue;
			const h = bucketHourLocal(d.getUTCHours(), utcOffset);
			chart[h] += 1;
		}
	}

	const total = chart.reduce((a, b) => a + b, 0);
	if (debug) {
		debug.hourlyCommitCount = total;
		debug.hourlyReposScanned = reposScanned;
		debug.hourlyReposWithCommits = reposWithCommits;
	}

	if (total === 0) {
		console.error(
			`[profile-card] hourly: zero commits (repos=${reposScanned}, withHistory=${reposWithCommits}, graphqlErrors=${res.errors?.length ?? 0})`,
		);
	}

	return chart;
}

export interface FetchTimingsMs {
	coreMs: number;
	yearTotalsMs: number;
	hourlyMs: number;
	activityMs: number;
	parallelMs: number;
	totalMs: number;
}

export async function fetchCardData(
	login: string,
	token: string,
	utcOffset: number,
	debug?: FetchDebugReport,
): Promise<CardData> {
	const totalStart = Date.now();
	const now = new Date();
	const since = new Date(now);
	since.setFullYear(since.getFullYear() - 1);

	const coreStart = Date.now();
	const coreRes = await githubGraphql<{ user: CoreUser | null }>(token, CORE_QUERY, { login }, 6000);
	const coreMs = Date.now() - coreStart;
	logGraphqlErrors('core', coreRes.errors);
	if (coreRes.errors?.length) {
		debug?.errors.core?.push(...coreRes.errors.map((e) => e.message));
	}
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

	const lastYearTotal = calendar?.totalContributions ?? 0;
	const createdAt = user.createdAt ?? now.toISOString();
	const years = contributionYearsForAccount(
		createdAt,
		user.contributionsCollection?.contributionYears ?? [],
	);

	const languages = buildLanguages(user.contributionsCollection?.commitContributionsByRepository ?? []);

	const userId = user.id;
	const parallelStart = Date.now();
	const yearPromise = (async () => {
		const t0 = Date.now();
		const r = await sumAllContributionYears(login, years, token, debug);
		return { ...r, ms: Date.now() - t0 };
	})();
	const hourlyPromise = userId
		? (async () => {
				const t0 = Date.now();
				const h = await fetchHourlyCommits(
					login,
					userId,
					token,
					utcOffset,
					since.toISOString(),
					now.toISOString(),
					debug,
				);
				return { hourly: h, ms: Date.now() - t0 };
			})()
		: Promise.resolve({ hourly: new Array(24).fill(0) as number[], ms: 0 });
	const activityPromise = (async () => {
		const t0 = Date.now();
		const items = await fetchRecentActivity(login, token, now, debug);
		return { items, ms: Date.now() - t0 };
	})();

	const [yearPack, hourlyPack, activityPack] = await Promise.all([
		yearPromise,
		hourlyPromise,
		activityPromise,
	]);
	const parallelMs = Date.now() - parallelStart;
	const totalAll = yearPack.total;
	const hourly = hourlyPack.hourly;
	const recentActivity = activityPack.items;

	const timings: FetchTimingsMs = {
		coreMs,
		yearTotalsMs: yearPack.ms,
		hourlyMs: hourlyPack.ms,
		activityMs: activityPack.ms,
		parallelMs,
		totalMs: Date.now() - totalStart,
	};
	console.error('[profile-card] fetch timings (ms)', JSON.stringify(timings));

	const joinedYear = new Date(createdAt).getFullYear();

	const displayTotal = totalAll > 0 ? totalAll : lastYearTotal;

	if (debug) {
		debug.login = user.login ?? login;
		debug.totalContributionsAllTime = displayTotal;
		debug.contributionsLastYear = lastYearTotal;
	}

	return {
		login: user.login ?? login,
		displayName: user.name ?? null,
		totalContributionsLabel: formatCompactCount(displayTotal),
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

export function emptyDebugReport(): FetchDebugReport {
	return {
		login: '',
		totalContributionsAllTime: 0,
		contributionsLastYear: 0,
		yearsQueried: [],
		yearTotals: {},
		yearTotalsSum: 0,
		hourlyCommitCount: 0,
		hourlyReposScanned: 0,
		hourlyReposWithCommits: 0,
		errors: {
			core: [],
			yearTotals: [],
			hourly: [],
			activity: [],
		},
	};
}

export async function fetchDebugReport(
	login: string,
	token: string,
	utcOffset: number,
): Promise<FetchDebugReport> {
	const debug = emptyDebugReport();
	await fetchCardData(login, token, utcOffset, debug);
	return debug;
}