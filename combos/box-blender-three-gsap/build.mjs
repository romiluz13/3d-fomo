import { build } from 'esbuild';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { licencesOf, packagesIn } from '../../scripts/licences.mjs';

await rm('dist', { recursive: true, force: true });
await mkdir('dist');
const { metafile } = await build({ metafile: true, entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', legalComments: 'none' });
await writeFile('dist/licenses.txt', licencesOf(packagesIn(metafile)));
for (const file of ['index.html', 'still.webp', 'assets/box.glb', 'assets/light.webp']) await cp(file, `dist/${file.split('/').pop()}`);
