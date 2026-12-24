// Measures the files a combo ships and writes them into its recipe.json: node sizes.mjs <folder>
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const dir = join(fileURLToPath(new URL('.', import.meta.url)), process.argv[2]);
const shipped = process.argv[2] === 'box-mp4' ? ['box.mp4'] : readdirSync(join(dir, 'dist')).map((f) => `dist/${f}`);
// The still is only fetched when WebGL fails, so it is listed but not counted.
const files = Object.fromEntries(shipped.map((f) => {
  const body = readFileSync(join(dir, f));
  // Hosts send pictures, models and films as they are.
  return [f, { bytes: body.length, gzip: /\.(webp|glb|mp4)$/.test(f) ? body.length : gzipSync(body, { level: 9 }).length }];
}));
const total = Object.entries(files).reduce((sum, [f, s]) => (f === 'dist/still.webp' ? sum : sum + s.gzip), 0);
const path = join(dir, 'recipe.json');
const recipe = JSON.parse(readFileSync(path, 'utf8'));
recipe.sizes = { total_gzip: total, files };
writeFileSync(path, JSON.stringify(recipe, null, 2) + '\n');
console.log(total, files);
