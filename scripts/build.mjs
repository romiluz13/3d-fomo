import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { loadWall } from '../lib/load.mjs';
import { agentsPage } from '../site/agents.mjs';
import { page } from '../site/page.mjs';
import { asPage, askFor, GUIDE, homeOf, LIVE } from '../lib/guide.mjs';
import { licencesOf, packagesIn } from './licences.mjs';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
const out = at('site/dist');
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const sent = (f) => (/\.(webp|woff2|mp4|png|jpg|glb|bin)$/.test(f) ? statSync(f).size : gzipSync(readFileSync(f)).length);
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, 'fonts'), { recursive: true });
cpSync(at('node_modules/@fontsource/bowlby-one/files/bowlby-one-latin-400-normal.woff2'), path.join(out, 'fonts/bowlby-one.woff2'));
cpSync(at('node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2'), path.join(out, 'fonts/hanken-grotesk.woff2'));
for (const f of ['shop.glb', 'light.webp']) {
  if (!existsSync(at('site/shop', f))) throw new Error(`site/shop/${f} is missing. Run: npm run shop`);
  if (f.endsWith('.glb')) writeFileSync(path.join(out, 'shop.bin'), gzipSync(readFileSync(at('site/shop', f)), { level: 9 }));
  else cpSync(at('site/shop', f), path.join(out, f));
}
if (existsSync(at('site/shop/shop.webp'))) cpSync(at('site/shop/shop.webp'), path.join(out, 'shop.webp'));
else console.warn('site/shop/shop.webp is missing. Run: node scripts/still.mjs, then build again');
cpSync(at('site/icon.svg'), path.join(out, 'icon.svg'));
const { metafile } = await build({ metafile: true, absWorkingDir: root, entryPoints: [at('site/src/main.js'), at('site/src/style.css')], outdir: out, bundle: true, splitting: true, format: 'esm', minify: true, external: ['fonts/*'], legalComments: 'none', logLevel: 'warning' });
const shopTotal = files(out).reduce((n, f) => n + sent(f), 0);
// Copied after the total: no visitor downloads it.
if (existsSync(at('site/shop/share.jpg'))) cpSync(at('site/shop/share.jpg'), path.join(out, 'share.jpg'));
if (existsSync(at('site/shop/shop-tall.webp'))) cpSync(at('site/shop/shop-tall.webp'), path.join(out, 'shop-tall.webp'));
if (existsSync(at('site/ran'))) cpSync(at('site/ran'), path.join(out, 'ran'), { recursive: true });

const tools = json(at('data/tools.json'));
const combos = [];
for (const id of ['box-blender-three-gsap', 'box-r3f-drei', 'box-mp4']) {
  const from = at('combos', id);
  const recipe = existsSync(path.join(from, 'recipe.json')) ? json(path.join(from, 'recipe.json')) : {};
  const lacks = [
    ...['name', 'prompt', 'date', 'machine', 'good_at', 'bad_at', 'stack'].filter((k) => !recipe[k]?.length),
    ...(recipe.stack ?? []).filter((t) => !tools.some((x) => x.id === t)).map((t) => `a record of the tool ${t}`),
    ...(existsSync(path.join(from, 'closed.webp')) ? [] : ['closed.webp']),
    ...(['dist/index.html', 'box.mp4'].some((f) => existsSync(path.join(from, f))) ? [] : ['a build']),
  ];
  if (lacks.length) {
    console.warn(`left out ${id}: it lacks ${lacks.join(', ')}`);
    continue;
  }
  const live = existsSync(path.join(from, 'dist/index.html'));
  const to = path.join(out, 'combos', id);
  mkdirSync(to, { recursive: true });
  cpSync(path.join(from, 'closed.webp'), path.join(to, 'closed.webp'));
  cpSync(path.join(from, live ? 'dist' : 'box.mp4'), path.join(to, live ? 'dist' : 'box.mp4'), { recursive: true });
  const total = files(live ? path.join(to, 'dist') : to).filter((f) => (live ? !/still\.webp$|licenses\.txt$/.test(f) : f.endsWith('.mp4'))).reduce((n, f) => n + sent(f), 0);
  combos.push({ id, live, total, ...recipe });
}

const filmAt = at('combos/first-film');
let film;
if (['recipe.json', 'film.mp4', 'still.webp'].every((f) => existsSync(path.join(filmAt, f)))) {
  const to = path.join(out, 'combos/first-film');
  mkdirSync(to, { recursive: true });
  for (const f of ['film.mp4', 'still.webp']) cpSync(path.join(filmAt, f), path.join(to, f));
  film = { ...json(path.join(filmAt, 'recipe.json')), order: readFileSync(path.join(filmAt, 'order.txt'), 'utf8').trim() };
  const againAt = at('combos/second-film');
  if (existsSync(againAt)) {
    cpSync(path.join(againAt, 'film.mp4'), path.join(out, 'combos/second-film/film.mp4'));
    cpSync(path.join(againAt, 'still.webp'), path.join(out, 'combos/second-film/still.webp'));
    film.again = { ...json(path.join(againAt, 'recipe.json')), order: readFileSync(path.join(againAt, 'order.txt'), 'utf8').trim() };
  }
} else console.warn('left out the first film: combos/first-film lacks recipe.json, film.mp4 or still.webp');

const brief = existsSync(at('combos/BRIEF.md')) ? readFileSync(at('combos/BRIEF.md'), 'utf8').replace(/^#.*\n/gm, '').replace(/^["“\s]+|["”\s]+$/g, '') : '';
const wall = loadWall(root);
const site = process.env.SITE_URL;
const home = homeOf(site || LIVE);
const repo = json(at('package.json')).homepage;
const write = (total) => page({ wall, tools, combos, shop: { total, ...json(at('site/shop/recipe.json')) }, brief, ask: askFor(home), repo, site, film, freeParts: json(at('data/free-parts.json')), news: json(at('data/new.json')) });
const everything = shopTotal + gzipSync(write(shopTotal)).length;
const html = write(everything);
const fonts = ['node_modules/@fontsource/bowlby-one', 'node_modules/@fontsource-variable/hanken-grotesk'];
const boxes = files(path.join(out, 'combos')).filter((f) => f.endsWith('licenses.txt'));
writeFileSync(path.join(out, 'licenses.txt'), ['The shop', licencesOf([...packagesIn(metafile), ...fonts].map((d) => at(d))), ...boxes.flatMap((f) => [`The box in ${path.relative(out, path.dirname(f))}`, readFileSync(f, 'utf8')])].join('\n\n'));
writeFileSync(path.join(out, 'index.html'), html);
const skill = readFileSync(at(GUIDE, 'SKILL.md'), 'utf8');
const lists = readdirSync(at(GUIDE, 'references')).map((name) => ({ name, text: readFileSync(at(GUIDE, 'references', name), 'utf8') }));
cpSync(at('site/tested'), path.join(out, 'tested'), { recursive: true });
cpSync(at(GUIDE, 'references'), path.join(out, 'guide'), { recursive: true });
writeFileSync(path.join(out, 'llms.txt'), asPage(skill, home));
mkdirSync(path.join(out, 'agents'));
writeFileSync(path.join(out, 'agents/index.html'), agentsPage({ tested: json(at('data/with-without.json')), skill, files: lists.map(({ name, text }) => ({ name, title: text.match(/^# (.*)$/m)[1], size: Buffer.byteLength(text) })), home, repo }));
console.log(`site/dist: the shop is ${Math.round(everything / 1000)} kB to download, ${combos.length} boxes on the counter`);
