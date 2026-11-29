export interface FetchDebugReport {
	login: string;
	totalContributionsAllTime: number;
	contributionsLastYear: number;
	yearsQueried: number[];
	yearTotals: Record<number, number>;
	yearTotalsSum: number;
	hourlyCommitCount: number;
	hourlyReposScanned: number;
	hourlyReposWithCommits: number;
	errors: {
		core?: string[];
		yearTotals?: string[];
		hourly?: string[];
		activity?: string[];
	};
}