import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { licencesOf, packagesIn } from '../../scripts/licences.mjs';

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
const { metafile } = await build({ metafile: true, entryPoints: ['src/main.jsx'], bundle: true, minify: true, format: 'esm', target: 'es2022', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, outfile: 'dist/app.js', legalComments: 'none' });
await writeFile('dist/licenses.txt', licencesOf(packagesIn(metafile)));
await cp('index.html', 'dist/index.html');
// still.mjs photographs the built page, so the first build has no still yet.
if (existsSync('still.webp')) await cp('still.webp', 'dist/still.webp');
