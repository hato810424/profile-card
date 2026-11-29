export type ActivityKind = 'commit' | 'pull_request';

export interface MonthlyPoint {
	label: string;
	count: number;
}

export interface LanguageSlice {
	name: string;
	color: string;
	count: number;
	pct: string;
}

export interface ActivityItem {
	kind: ActivityKind;
	repo: string;
	title: string;
	when: string;
	isPrivate: boolean;
	occurredAt: string;
	/** Number of commits represented when kind is commit (after grouping). */
	commitCount?: number;
	/** Number of pull requests represented when kind is pull_request (after grouping). */
	pullRequestCount?: number;
}

export interface CardData {
	login: string;
	displayName: string | null;
	totalContributionsLabel: string;
	ownedRepos: number;
	joinedYear: number;
	joinedAgo: string;
	location: string | null;
	contributionsLastYear: number;
	monthly: MonthlyPoint[];
	hourly: number[];
	utcOffset: number;
	languages: LanguageSlice[];
	recentActivity: ActivityItem[];
}