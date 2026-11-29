import type { LanguageSlice } from './types.ts';
import { LEGEND_SWATCH } from './text-layout.ts';

/** Space between swatch and label text (px). */
export const LEGEND_SWATCH_TEXT_GAP = 6;
/** Fixed gap between legend items (swatch-to-swatch trailing edge → next swatch). */
export const LEGEND_ITEM_GAP = 18;

/**
 * Per-character widths for 11px system UI sans (approx. -apple-system / Segoe UI).
 * Tuned so sequential layout gaps stay even; refine with render tests if needed.
 */
const W11: Record<string, number> = {
	' ': 2.75,
	'.': 2.6,
	',': 2.6,
	':': 2.6,
	'%': 6.8,
	'+': 6.2,
	'-': 3.4,
	'0': 6.1,
	'1': 6.1,
	'2': 6.1,
	'3': 6.1,
	'4': 6.1,
	'5': 6.1,
	'6': 6.1,
	'7': 6.1,
	'8': 6.1,
	'9': 6.1,
	i: 2.8,
	l: 2.8,
	I: 2.8,
	j: 3.2,
	t: 3.5,
	f: 3.6,
	r: 3.8,
	'|': 2.6,
	'!': 3.2,
};
const DEFAULT_W = 6.05;
const NARROW_W = 5.0;
const WIDE_W = 7.35;
const NARROW = new Set(['a', 'c', 'e', 'g', 'k', 'n', 'o', 'p', 'q', 's', 'u', 'v', 'x', 'y', 'z']);
const WIDE = new Set(['M', 'W', 'm', 'w', '@']);

for (let code = 65; code <= 90; code++) {
	const ch = String.fromCharCode(code);
	if (!W11[ch]) W11[ch] = WIDE.has(ch) ? WIDE_W : 6.55;
}
for (let code = 97; code <= 122; code++) {
	const ch = String.fromCharCode(code);
	if (!W11[ch]) W11[ch] = NARROW.has(ch) ? NARROW_W : DEFAULT_W;
}

export function measureLegendTextWidth(text: string): number {
	let w = 0;
	for (const ch of text) {
		w += W11[ch] ?? DEFAULT_W;
	}
	return w;
}

/** Width of "Name pct" as rendered in two tspans (name + trailing space + pct). */
export function measureLegendItemLabel(name: string, pct: string): number {
	return measureLegendTextWidth(`${name} ${pct}`);
}

export interface LegendItemLayout {
	swatchX: number;
	textX: number;
	textWidth: number;
	itemWidth: number;
}

export function layoutLanguageLegend(
	languages: LanguageSlice[],
	startX: number,
): LegendItemLayout[] {
	const out: LegendItemLayout[] = [];
	let x = startX;
	for (const lang of languages) {
		const textWidth = measureLegendItemLabel(lang.name, lang.pct);
		const swatchX = x;
		const textX = x + LEGEND_SWATCH + LEGEND_SWATCH_TEXT_GAP;
		const itemWidth = LEGEND_SWATCH + LEGEND_SWATCH_TEXT_GAP + textWidth;
		out.push({ swatchX, textX, textWidth, itemWidth });
		x += itemWidth + LEGEND_ITEM_GAP;
	}
	return out;
}

/** Gap in px between the end of item i and the swatch of item i+1 (should equal LEGEND_ITEM_GAP). */
export function legendInterItemGaps(layout: LegendItemLayout[]): number[] {
	const gaps: number[] = [];
	for (let i = 0; i < layout.length - 1; i++) {
		const end = layout[i].swatchX + layout[i].itemWidth;
		gaps.push(layout[i + 1].swatchX - end);
	}
	return gaps;
}