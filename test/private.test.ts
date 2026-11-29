import { describe, expect, it } from 'vitest';
import { maskAndGroupActivity } from '../src/card/activity.ts';
import {
	PRIVATE_COMMIT_LABEL,
	PRIVATE_PR_LABEL,
	PRIVATE_REPO_LABEL,
	maskActivityList,
	scrubPrivateFromText,
} from '../src/card/private.ts';
import type { ActivityItem } from '../src/card/types.ts';
import { renderProfileCard } from '../src/card/render.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('private data masking', () => {
	const privateCommit: ActivityItem = {
		kind: 'commit',
		repo: 'top-secret',
		title: 'database credentials',
		when: '1 day ago',
		isPrivate: true,
		occurredAt: '2025-01-01T00:00:00Z',
	};

	it('masks repository name and commit message', () => {
		const [masked] = maskActivityList([privateCommit]);
		expect(masked.repo).toBe(PRIVATE_REPO_LABEL);
		expect(masked.title).toBe(PRIVATE_COMMIT_LABEL);
	});

	it('masks pull request titles', () => {
		const pr: ActivityItem = { ...privateCommit, kind: 'pull_request', title: 'WIP keys' };
		const [masked] = maskActivityList([pr]);
		expect(masked.title).toBe(PRIVATE_PR_LABEL);
	});

	it('does not leak private strings in rendered SVG', () => {
		const fixture = JSON.parse(
			readFileSync(join(process.cwd(), 'fixtures/card-data-private-activity.json'), 'utf-8'),
		);
		fixture.recentActivity = maskAndGroupActivity(fixture.recentActivity);
		const svg = renderProfileCard(fixture);
		expect(svg).toContain(PRIVATE_REPO_LABEL);
		expect(svg).toContain(PRIVATE_COMMIT_LABEL);
		expect(svg).not.toContain('secret-internal-tool');
		expect(svg).not.toContain('leaked password');
		expect(svg).not.toContain('super-secret');
		expect(svg).not.toContain('API keys');
	});

	it('scrubPrivateFromText replaces known private repo names', () => {
		const names = new Set(['top-secret']);
		expect(scrubPrivateFromText('worked on top-secret today', names)).toBe(
			`worked on ${PRIVATE_REPO_LABEL} today`,
		);
	});
});