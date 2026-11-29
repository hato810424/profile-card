import { escapeXml } from './escape.ts';

/** Visual separator with normal spaces (positioned tspans, no collapse). */
export const SPACED_DOT = ' · ';

export type TspanPart = {
	text: string;
	class?: string;
	/** dx from the previous glyph (first part ignores). Default 4. */
	dx?: number;
};

export function spaceWidth(size = 12): number {
	return approxTextWidth(' ', size);
}

export function approxTextWidth(s: string, size = 12): number {
	let w = 0;
	for (const ch of s) {
		if (ch === ' ' || ch === '\u00a0') w += size * 0.28;
		else if ('iltjfrI.,:·\'%'.includes(ch)) w += size * 0.32;
		else if ('mwMW@'.includes(ch)) w += size * 0.82;
		else if (ch >= 'A' && ch <= 'Z') w += size * 0.68;
		else w += size * 0.57;
	}
	return w;
}

export type PositionedPart = {
	text: string;
	class?: string;
	/** Gap before this tspan in px (use instead of leading spaces in text). */
	padBefore?: number;
};

/** Each tspan gets an absolute x; leading spaces in text are stripped by many SVG engines. */
export function positionedTspans(
	startX: number,
	parts: PositionedPart[],
	fontSize = 12,
): string {
	let x = startX;
	return parts
		.map((part) => {
			if (part.padBefore) x += part.padBefore;
			const cls = part.class ? ` class="${part.class}"` : '';
			const raw = part.text.includes('&') || part.text.includes('<') ? part.text : escapeXml(part.text);
			const el = `<tspan x="${x.toFixed(2)}"${cls}>${raw}</tspan>`;
			const measure =
				part.text === '&#160;&#183;&#160;'
					? approxTextWidth('\u00a0·\u00a0', fontSize)
					: approxTextWidth(part.text, fontSize);
			x += measure;
			return el;
		})
		.join('');
}

/** One tspan: nbsp · nbsp (symmetric, does not collapse in camo/Chrome). */
export function dotSeparatorPart(padBefore = spaceWidth()): PositionedPart {
	return { text: '&#160;&#183;&#160;', class: 'dot', padBefore };
}

export function tspans(parts: TspanPart[]): string {
	return parts
		.map((part, i) => {
			const attrs: string[] = [];
			if (part.class) attrs.push(`class="${part.class}"`);
			if (i > 0) attrs.push(`dx="${part.dx ?? 4}"`);
			const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
			const raw = part.text.includes('&') || part.text.includes('<') ? part.text : escapeXml(part.text);
			return `<tspan${attrStr}>${raw}</tspan>`;
		})
		.join('');
}