import { escapeXml } from './escape.ts';

/** Minimal valid SVG for camo when fresh data exceeds the render budget. */
export function placeholderCardSvg(login: string): string {
	const user = escapeXml(login);
	return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="848" height="480" viewBox="0 0 848 480" role="img" aria-labelledby="title">
  <title id="title">${user} — profile card (updating)</title>
  <rect width="848" height="480" fill="#0d1117" stroke="#30363d"/>
  <text x="424" y="228" fill="#8b949e" font-family="system-ui,sans-serif" font-size="14" text-anchor="middle">${user}</text>
  <text x="424" y="252" fill="#6e7681" font-family="system-ui,sans-serif" font-size="12" text-anchor="middle">Refreshing profile data…</text>
</svg>`;
}