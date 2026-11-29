import { monotoneCubicPath } from './charts.ts';
import { activityDetailText, activityRepoLabel } from './activity.ts';
import { escapeXml } from './escape.ts';
import { formatLocaleInt } from './format.ts';
import {
	approxTextWidth,
	dotSeparatorPart,
	positionedTspans,
	spaceWidth,
	tspans,
} from './text-layout.ts';
import type { ActivityItem } from './types.ts';
import type { CardData, LanguageSlice } from './types.ts';

const W = 848;
const H = 480;
const PAD_X = 32;
const BG = '#0d1117';
const BORDER = '#30363d';
const TEXT = '#e6edf3';
const MUTED = '#8b949e';
const GRID = '#21262d';
const ACCENT = '#58a6ff';
const FONT =
	"-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif";
const RX = 12;

const content_l = PAD_X;
const content_r = W - PAD_X;
const content_w = content_r - content_l;

const header_name_y = 44;
const header_meta_y = 66;
const section_y = 96;
const plot_top = 114;
const plot_h = 112;
const plot_bottom = plot_top + plot_h;
const xlab_y = 244;

const gap = 36;
const y_label_w = 26;
const left_w = 500;
const right_w = content_w - left_w - gap;
const left_x = content_l;
const right_x = content_l + left_w + gap;
const m_plot_x = left_x + y_label_w;
const m_plot_w = left_x + left_w - m_plot_x;
const h_plot_x = right_x;
const h_plot_w = right_w;

const lang_title_y = 276;
const bar_y = 290;
const bar_h = 8;
const legend_y = 314;
const divider_y = 332;
const activity_title_y = 350;

function utcLabel(offset: number): string {
	if (offset === 0) return 'UTC';
	return offset > 0 ? `UTC+${offset}` : `UTC${offset}`;
}

function buildMetaLine(data: CardData): string {
	const sp = spaceWidth(12);
	const segments = [
		{ text: data.totalContributionsLabel, class: 'meta-em' },
		{ text: 'total contributions', padBefore: sp },
		dotSeparatorPart(sp),
		{ text: String(data.ownedRepos), class: 'meta-em' },
		{ text: 'repos', padBefore: sp },
		dotSeparatorPart(sp),
		{ text: 'Joined' },
		{ text: String(data.joinedYear), class: 'meta-em', padBefore: sp },
		dotSeparatorPart(sp),
		{ text: data.joinedAgo },
	];
	if (data.location) {
		segments.push(dotSeparatorPart(sp), { text: data.location });
	}
	return positionedTspans(content_l, segments, 12);
}

function activityIconMarkup(item: ActivityItem, iconClass: string): string {
	if (item.kind === 'pull_request') {
		return (
			`      <circle class="${iconClass}" cx="3.2" cy="3" r="1.45" fill="none"/>` +
			`      <circle class="${iconClass}" cx="8.8" cy="3" r="1.45" fill="none"/>` +
			`      <path class="${iconClass}" d="M3.2 4.45v2.2M3.2 6.65h5.6M8.8 4.45v1.2"/>`
		);
	}
	return (
		`      <path class="${iconClass}" d="M6 1.3v2.9M6 7.8v2.9"/>` +
		`      <circle class="${iconClass}" cx="6" cy="6" r="1.9" fill="none"/>`
	);
}

function langLegend(languages: LanguageSlice[]): string {
	const items: string[] = [];
	let lx = content_l;
	const sw = 8;
	const item_gap = 24;
	for (const lang of languages) {
		const label = `${lang.name}  ${lang.pct}`;
		items.push(
			`    <rect x="${lx.toFixed(1)}" y="${legend_y - 8}" width="${sw}" height="${sw}" rx="1.5" fill="${escapeXml(lang.color)}"/>`,
			`    <text y="${legend_y - 1}" class="legend">` +
				positionedTspans(lx + sw + 6, [
					{ text: lang.name, class: 'legend-name' },
					{ text: lang.pct, class: 'legend-pct', padBefore: spaceWidth(11) },
				], 11) +
				'</text>',
		);
		lx += sw + 6 + approxTextWidth(label) + item_gap;
	}
	return items.join('\n');
}

function activityRows(data: CardData): string {
	const row_h = 22;
	const rows: string[] = [];
	data.recentActivity.slice(0, 5).forEach((item, i) => {
		const row_y = activity_title_y + 18 + i * row_h;
		const icon_y = row_y - 9.5;
		const priv = item.isPrivate;
		const titleClass = priv ? 'act-title act-title-private' : 'act-title';
		const repoClass = priv ? 'act-repo act-repo-private' : 'act-repo';
		const timeClass = priv ? 'act-time act-time-private' : 'act-time';
		const iconClass = priv ? 'icon icon-private' : 'icon';
		const repo = activityRepoLabel(item);
		const detail = activityDetailText(item);
		const when = escapeXml(item.when);
		const titleX = content_l + 20;
		const sp = spaceWidth(12);
		const titleTspans = positionedTspans(titleX, [
			{ text: repo, class: repoClass },
			dotSeparatorPart(sp),
			{ text: detail },
		], 12);
		rows.push(
			`    <g transform="translate(${content_l},${icon_y.toFixed(1)})">`,
			activityIconMarkup(item, iconClass),
			`    </g>`,
			`    <text y="${row_y}" class="${titleClass}">${titleTspans}</text>`,
			`    <text x="${content_r}" y="${row_y}" class="${timeClass}" text-anchor="end">${when}</text>`,
		);
	});

	return rows.join('\n');
}

export function renderProfileCard(data: CardData): string {
	const displayName = data.displayName ?? data.login;

	const values = data.monthly.map((m) => m.count);
	const labels = data.monthly.map((m) => m.label);
	const y_max = Math.max(300, ...values, 1);
	const n = Math.max(values.length, 2);

	const xs = values.map((_, i) => m_plot_x + (m_plot_w * i) / (n - 1));
	const ys = values.map((v) => plot_bottom - (v / y_max) * plot_h);
	const pts = xs.map((x, i) => ({ x, y: ys[i] }));
	const line_d = monotoneCubicPath(pts);
	const area_d =
		values.length > 0
			? `${line_d} L${xs[xs.length - 1].toFixed(2)},${plot_bottom.toFixed(2)} L${xs[0].toFixed(2)},${plot_bottom.toFixed(2)} Z`
			: '';

	const y_ticks = [0, 100, 200, 300].filter((t) => t <= y_max || t === 0);
	const grid = y_ticks.map((t) => {
		const yy = plot_bottom - (t / y_max) * plot_h;
		return `    <line x1="${m_plot_x.toFixed(1)}" x2="${(m_plot_x + m_plot_w).toFixed(1)}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" class="grid"/>`;
	});
	const y_labs = y_ticks.map((t) => {
		const yy = plot_bottom - (t / y_max) * plot_h;
		return `    <text x="${(m_plot_x - 8).toFixed(1)}" y="${(yy + 3.5).toFixed(1)}" class="tick" text-anchor="end">${t}</text>`;
	});

	const x_labs = labels
		.map((lab, i) => (i % 2 === 0 ? { lab, i } : null))
		.filter(Boolean)
		.map((entry) => {
			const { lab, i } = entry as { lab: string; i: number };
			return `    <text x="${xs[i].toFixed(1)}" y="${xlab_y}" class="tick" text-anchor="middle">${escapeXml(lab)}</text>`;
		});

	const h_max = Math.max(1, ...data.hourly, 35);
	const nbar = 24;
	const slot = h_plot_w / nbar;
	const bar_gap = 2.2;
	const bar_w = slot - bar_gap;
	const hMaxVal = Math.max(...data.hourly);
	const bars = data.hourly.map((v, i) => {
		let bh = (v / h_max) * plot_h;
		let y = plot_bottom - bh;
		let opacity = v === hMaxVal ? 0.95 : 0.8;
		if (v === 0) {
			bh = 1;
			y = plot_bottom - 1;
			opacity = 0.25;
		}
		const x = h_plot_x + i * slot + bar_gap / 2;
		return `    <rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${bar_w.toFixed(2)}" height="${bh.toFixed(2)}" rx="1.2" fill="${ACCENT}" fill-opacity="${opacity}"/>`;
	});

	const h_x_labs = [0, 6, 12, 18, 23].map((i) => {
		const cx = h_plot_x + i * slot + slot / 2;
		return `    <text x="${cx.toFixed(1)}" y="${xlab_y}" class="tick" text-anchor="middle">${i}</text>`;
	});

	const langTotal = data.languages.reduce((s, l) => s + l.count, 0) || 1;
	let cursor = content_l;
	const segs = data.languages.map((lang, i) => {
		let w = content_w * (lang.count / langTotal);
		if (i === data.languages.length - 1) w = content_r - cursor;
		const seg = `    <rect x="${cursor.toFixed(2)}" y="${bar_y}" width="${w.toFixed(2)}" height="${bar_h}" fill="${escapeXml(lang.color)}"/>`;
		cursor += w;
		return seg;
	});

	const metaLine = buildMetaLine(data);
	const nameLine = positionedTspans(
		content_l,
		[
			{ text: data.login },
			{ text: `(${displayName})`, class: 'name-aka', padBefore: spaceWidth(20) },
		],
		20,
	);

	const descLangs = data.languages.map((l) => l.name).join(', ') || 'n/a';

	return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">
  <title id="title">${escapeXml(data.login)} (${escapeXml(displayName)}) — GitHub profile summary</title>
  <desc id="desc">${escapeXml(data.totalContributionsLabel)} total contributions, ${data.ownedRepos} repos, joined ${data.joinedYear}. ${data.contributionsLastYear} contributions in the last year. Top languages by commit: ${escapeXml(descLangs)}.</desc>

  <style>
    :root { color-scheme: dark; }
    text {
      font-family: ${FONT};
      fill: ${TEXT};
      -webkit-font-smoothing: antialiased;
    }
    .name { font-size: 20px; font-weight: 600; letter-spacing: -0.02em; }
    .name-aka { font-weight: 400; fill: ${MUTED}; }
    .meta { font-size: 12px; fill: ${MUTED}; }
    .meta-em { fill: #c9d1d9; }
    .dot { fill: #484f58; font-size: 12px; }
    .section { font-size: 11px; font-weight: 500; fill: ${MUTED}; letter-spacing: 0.01em; }
    .section-val { font-size: 11px; font-weight: 500; fill: #c9d1d9; }
    .tick { font-size: 10px; fill: ${MUTED}; }
    .legend { font-size: 11px; }
    .legend-name { fill: #c9d1d9; }
    .legend-pct { fill: ${MUTED}; }
    .act-repo { font-size: 12px; font-weight: 500; fill: #c9d1d9; }
    .act-title { font-size: 12px; fill: ${MUTED}; }
    .act-time { font-size: 11px; fill: ${MUTED}; }
    .act-repo-private { fill: #6e7681; }
    .act-title-private { fill: #6e7681; }
    .act-time-private { fill: #6e7681; }
    .icon-private { stroke: #6e7681; }
    .grid { stroke: ${GRID}; stroke-width: 1; fill: none; shape-rendering: crispEdges; }
    .divider { stroke: ${GRID}; stroke-width: 1; fill: none; shape-rendering: crispEdges; }
    .area { fill: ${ACCENT}; fill-opacity: 0.18; }
    .line { fill: none; stroke: ${ACCENT}; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
    .icon { fill: none; stroke: ${MUTED}; stroke-width: 1.2; stroke-linecap: round; stroke-linejoin: round; }
  </style>

  <defs>
    <clipPath id="card-clip">
      <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${RX}" ry="${RX}"/>
    </clipPath>
    <clipPath id="lang-bar">
      <rect x="${content_l}" y="${bar_y}" width="${content_w}" height="${bar_h}" rx="4" ry="4"/>
    </clipPath>
  </defs>

  <rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="${RX}" ry="${RX}" fill="${BG}" stroke="${BORDER}" stroke-width="1"/>

  <g id="header">
    <text x="${content_l}" y="${header_name_y}" class="name">${nameLine}</text>
    <text x="${content_l}" y="${header_meta_y}" class="meta">${metaLine}</text>
  </g>

  <g id="monthly">
    <text x="${left_x}" y="${section_y}" class="section">Contributions last year</text>
    <text x="${left_x + left_w}" y="${section_y}" class="section-val" text-anchor="end">${escapeXml(formatLocaleInt(data.contributionsLastYear))}</text>
${grid.join('\n')}
${y_labs.join('\n')}
    ${values.length > 0 ? `<path d="${area_d}" class="area"/>` : ''}
    ${values.length > 0 ? `<path d="${line_d}" class="line"/>` : ''}
${x_labs.join('\n')}
  </g>

  <g id="hourly">
    <text x="${right_x}" y="${section_y}" class="section">Commits by hour</text>
    <text x="${right_x + right_w}" y="${section_y}" class="section-val" text-anchor="end">${escapeXml(utcLabel(data.utcOffset))}</text>
    <line x1="${h_plot_x.toFixed(1)}" x2="${(h_plot_x + h_plot_w).toFixed(1)}" y1="${plot_bottom}" y2="${plot_bottom}" class="grid"/>
${bars.join('\n')}
${h_x_labs.join('\n')}
  </g>

  <g id="languages">
    <text x="${content_l}" y="${lang_title_y}" class="section">Top languages by commit</text>
    <g clip-path="url(#lang-bar)">
${segs.join('\n')}
    </g>
${langLegend(data.languages)}
  </g>

  <line x1="${content_l}" x2="${content_r}" y1="${divider_y}" y2="${divider_y}" class="divider"/>

  <g id="activity">
    <text x="${content_l}" y="${activity_title_y}" class="section">Recent activity</text>
${activityRows(data)}
  </g>
</svg>
`;
}