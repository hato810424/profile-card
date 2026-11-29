import { escapeXml } from './escape.ts';

export type FlowPart = {
	text: string;
	class?: string;
};

/** Encode interior middot gaps and trailing boundary space as &#160; (never leading). */
export function toSvgTextContent(text: string): string {
	let s = text.replace(/ · /g, '\u00a0·\u00a0');
	if (s.endsWith(' ')) s = `${s.slice(0, -1)}\u00a0`;
	return escapeXml(s).replace(/\u00a0/g, '&#160;');
}

/**
 * One &#160; per tspan boundary: trailing on the previous part only.
 * Leading spaces on parts after the first are stripped (handled by prior trailing).
 */
export function flowTspans(parts: FlowPart[]): string {
	const texts = parts.map((p) => p.text);
	for (let i = 1; i < texts.length; i++) {
		texts[i] = texts[i].replace(/^\s+/, '');
	}
	for (let i = 0; i < texts.length - 1; i++) {
		const cur = texts[i];
		if (!cur.endsWith(' ') && !/[\u00a0·]$/.test(cur)) {
			texts[i] = `${cur} `;
		}
	}
	return parts
		.map((part, i) => {
			const cls = part.class ? ` class="${part.class}"` : '';
			return `<tspan${cls}>${toSvgTextContent(texts[i])}</tspan>`;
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