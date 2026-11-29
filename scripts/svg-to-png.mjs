import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const input = process.argv[2] ?? resolve(root, 'cards/card-data.svg');
const output = process.argv[3] ?? resolve(root, 'cards/card-data-fixture.png');

const sharp = (await import('sharp')).default;
const svg = readFileSync(input);
const png = await sharp(svg, { density: 144 }).png().toBuffer();
writeFileSync(output, png);
console.log(`Wrote ${output} (${png.length} bytes)`);