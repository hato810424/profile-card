import { escapeXml } from './escape.ts';

/** Spaced separator for inline SVG (non-collapsing). */
export const DOT_SEP = '&#160;&#183;&#160;';

export type TspanPart = {
	text: string;
	class?: string;
	/** dx from the previous glyph (first part ignores). Default 4. */
	dx?: number;
};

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

export function dotSepTspan(dx: number): string {
	return `<tspan class="dot" dx="${dx}">${DOT_SEP}</tspan>`;
}