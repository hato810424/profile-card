import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderProfileCard } from '../src/card/render.ts';
import type { CardData } from '../src/card/types.ts';
import { maskAndGroupActivity } from '../src/card/activity.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const fixtureName = process.argv[2] ?? 'card-data.json';
const raw = readFileSync(join(root, 'fixtures', fixtureName), 'utf-8');
const data = JSON.parse(raw) as CardData;
data.recentActivity = maskAndGroupActivity(data.recentActivity);

const svg = renderProfileCard(data);
const cardsDir = join(root, 'cards');
mkdirSync(cardsDir, { recursive: true });
const base = fixtureName.replace(/\.json$/, '');
const svgPath = join(cardsDir, `${base}.svg`);
writeFileSync(svgPath, svg, 'utf-8');
console.log(`Wrote ${svgPath} (${svg.length} bytes)`);