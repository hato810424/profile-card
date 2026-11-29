export function formatCompactCount(n: number): string {
	if (n < 1000) return String(n);
	if (n < 1_000_000) {
		const v = n / 1000;
		const s = v >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
		return `${s}k`;
	}
	const v = n / 1_000_000;
	const s = v >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
	return `${s}m`;
}

export function formatJoinedAgo(createdAt: string, now = new Date()): string {
	const created = new Date(createdAt);
	let years = now.getFullYear() - created.getFullYear();
	const monthDiff = now.getMonth() - created.getMonth();
	if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < created.getDate())) {
		years -= 1;
	}
	years = Math.max(0, years);
	return years === 1 ? '1 year' : `${years} years`;
}

export function formatLocaleInt(n: number): string {
	return n.toLocaleString('en-US');
}

/** Relative time in English (GitHub-style). */
export function relativeTime(iso: string, now = new Date()): string {
	const then = new Date(iso).getTime();
	const diffMs = now.getTime() - then;
	if (diffMs < 0) return 'just now';
	const sec = Math.floor(diffMs / 1000);
	if (sec < 60) return 'just now';
	const min = Math.floor(sec / 60);
	if (min < 60) return min === 1 ? '1 minute ago' : `${min} minutes ago`;
	const hrs = Math.floor(min / 60);
	if (hrs < 24) return hrs === 1 ? '1 hour ago' : `${hrs} hours ago`;
	const days = Math.floor(hrs / 24);
	if (days < 30) return days === 1 ? '1 day ago' : `${days} days ago`;
	const months = Math.floor(days / 30);
	if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
	const years = Math.floor(months / 12);
	return years === 1 ? '1 year ago' : `${years} years ago`;
}

export function pctOfTop5(count: number, top5Total: number): string {
	if (top5Total === 0) return '0%';
	return `${((count / top5Total) * 100).toFixed(1)}%`;
}