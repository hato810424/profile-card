import { escapeXml } from './escape.ts';

export type FlowPart = {
	text: string;
	class?: string;
};

/** Turn boundary spaces and spaces around · into &#160; (camo/resvg-safe). */
export function toSvgTextContent(text: string): string {
	let s = text.replace(/ · /g, '\u00a0·\u00a0');
	if (s.startsWith(' ')) s = `\u00a0${s.slice(1)}`;
	if (s.endsWith(' ')) s = `${s.slice(0, -1)}\u00a0`;
	return escapeXml(s).replace(/\u00a0/g, '&#160;');
}

/** Inline tspans with no x/dx — boundary gaps encoded as &#160; on both sides. */
export function flowTspans(parts: FlowPart[]): string {
	return parts
		.map((part, i) => {
			let text = part.text;
			const next = parts[i + 1];
			if (next && !text.endsWith(' ') && !/[\u00a0·]$/.test(text)) {
				text += ' ';
			}
			const cls = part.class ? ` class="${part.class}"` : '';
			return `<tspan${cls}>${toSvgTextContent(text)}</tspan>`;
		})
		.join('');
}

/** Single-line &lt;text&gt; with xml:space="preserve" (no whitespace between child tags). */
export function preserveText(openAttrs: string, innerTspans: string): string {
	const attrs = openAttrs.trim();
	return `<text xml:space="preserve"${attrs ? ` ${attrs}` : ''}>${innerTspans}</text>`;
}

/** Fixed swatch X positions for up to five legend items (mockup-aligned columns). */
export const LEGEND_SWATCH_X = [32, 159, 256, 377, 460] as const;
export const LEGEND_SWATCH = 8;
export const LEGEND_TEXT_OFFSET = 14;