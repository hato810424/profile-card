import { escapeXml } from './escape.ts';

export type FlowPart = {
	text: string;
	class?: string;
};

/** Inline tspans with no x/dx — browser lays out text naturally. */
export function flowTspans(parts: FlowPart[]): string {
	return parts
		.map((part) => {
			const cls = part.class ? ` class="${part.class}"` : '';
			return `<tspan${cls}>${escapeXml(part.text)}</tspan>`;
		})
		.join('');
}

/** Fixed swatch X positions for up to five legend items (mockup-aligned columns). */
export const LEGEND_SWATCH_X = [32, 159, 256, 377, 460] as const;
export const LEGEND_SWATCH = 8;
export const LEGEND_TEXT_OFFSET = 14;