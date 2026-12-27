import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { page, topTools, priceOf } from '../site/page.mjs';
import { agentsPage } from '../site/agents.mjs';
import { askFor } from '../lib/guide.mjs';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readData } from '../lib/files.mjs';
import { loadWall } from '../lib/load.mjs';
import { ROOT } from '../lib/root.mjs';
import { tempDir } from './tmp.mjs';

const tool = (id, free, more = {}) => ({ id, name: id.toUpperCase(), url: `https://example.test/${id}`, kind: 'library', free, cost: 'x', needs: null, npm: null, version: null, stars: null, checked: '2026-12-24', ...more });
const entry = (id, more = {}) => ({
  id, url: `https://x.com/ada/status/${id}`, author: 'ada', date: '2026-12-01', title: `Thing ${id}`, result: 'video',
  tools: [tool('blender', 'yes')], tools_link: `https://x.com/ada/status/${id}`, recipe: null, demo: null, likes: 5, link: { ok: true }, gone: false, tested: null, label: 'tools', needs: { installs: [], paid: [], hardware: [] }, ...more,
});
const combo = { id: 'box-a', name: 'Box A', stack: ['blender'], prompt: 'Make "a" box', machine: 'Apple M3 Pro', date: '2026-12-24', good_at: 'g', bad_at: 'b', total: 400000, live: true };
const build = (wall, combos = [combo]) => page({ wall, tools: [tool('blender', 'yes'), tool('fal', 'no')], combos, shop: { total: 900000, prompt: 'p' }, brief: 'Show a box', ask: 'Read "the guide"' });
const tickets = (html) => html.split('<article class="ticket"').slice(1).map((t) => t.split('</article>')[0]);

test('every entry is one ticket that links to its own post', () => {
  const t = tickets(build([entry('1'), entry('2')]));
  assert.equal(t.length, 2);
  assert.match(t[0], /href="https:\/\/x\.com\/ada\/status\/1"/);
});

test('text from posts cannot become markup', () => {
  const html = build([entry('1', { title: '<img src=x onerror=alert(1)>', label: 'shared', recipe: { quote: '"<script>bad()</script>', link: 'https://example.test/r' } })]);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>bad/);
});

test('a recipe nobody here opened is the author’s claim, quoted and linked, never with a copy button', () => {
  const [t] = tickets(build([entry('1', { label: 'claimed', recipe: { quote: 'use blender', link: 'https://example.test/r' } })]));
  assert.match(t, /use blender/);
  assert.match(t, /https:\/\/example\.test\/r/);
  assert.match(t, /Author says it’s shared/);
  assert.match(t, /We have not opened it/);
  assert.doesNotMatch(t, /data-copy|Recipe shared/);
});

test('our tested combos carry the copy button, the machine and the date', () => {
  const html = build([entry('1')]);
  assert.match(html, /data-copy="Make &quot;a&quot; box"/);
  assert.match(html, /Apple M3 Pro/);
});

test('mysteries start hidden, and the box for them shows only when there are some', () => {
  const html = build([entry('1', { label: 'mystery', tools: [] }), entry('2')]);
  assert.match(tickets(html).at(-1).split('>')[0], / hidden$/);
  assert.match(html, /Mysteries too/);
  assert.doesNotMatch(build([entry('2')]), /Mysteries too|Mystery/);
});

test('a tool without a record is printed, and keeps the ticket out of "all tools free"', () => {
  const [t] = tickets(build([entry('1', { also: ['Rust worldgen crate'] })]));
  assert.match(t, /Also used: Rust worldgen crate/);
  assert.doesNotMatch(t, /data-free/);
});

test('when the tools were named in another post, the ticket links to it', () => {
  assert.match(tickets(build([entry('1', { tools_link: 'https://x.com/ada/status/999' })]))[0], /href="https:\/\/x\.com\/ada\/status\/999"[^>]*>More from the author on the tools/);
  assert.doesNotMatch(tickets(build([entry('1')]))[0], /More from the author on the tools/);
});

test('claimed recipes come before tools-only orders', () => {
  const html = build([entry('1'), entry('2', { label: 'claimed', recipe: { quote: 'q', link: 'https://example.test/r' } })]);
  assert.ok(html.indexOf('Thing 2') < html.indexOf('Thing 1'));
});

test('free means every tool is known to be free', () => {
  const free = (t) => /data-free="1"/.test(tickets(build([entry('1', { tools: t })]))[0]);
  assert.equal(free([tool('a', 'yes'), tool('b', 'yes')]), true);
  assert.equal(free([tool('a', 'yes'), tool('b', 'unknown')]), false);
  assert.equal(free([tool('a', 'yes'), tool('b', 'limits')]), false);
});

test('prices say only what we know', () => {
  assert.equal(priceOf(tool('a', 'yes')), 'free');
  assert.equal(priceOf(tool('a', 'limits')), 'free, with limits');
  assert.equal(priceOf(tool('a', 'no')), 'paid');
  assert.equal(priceOf(tool('a', 'unknown')), 'price not found');
});

test('the most ordered board counts real orders', () => {
  assert.deepEqual(topTools([entry('1'), entry('2', { tools: [tool('blender', 'yes'), tool('three', 'yes')] })]).slice(0, 2), [['BLENDER', '2 orders'], ['THREE', '1 order']]);
});

test('recipes we opened come first and say what we found', () => {
  const opened = { quote: null, link: 'https://example.test/r', opened: '2026-12-24', note: 'The repo has the scripts.' };
  const html = build([entry('1', { label: 'claimed', likes: 900, recipe: { quote: 'q', link: 'https://example.test/r' } }), entry('2', { label: 'shared', likes: 1, recipe: opened })]);
  assert.ok(html.indexOf('Thing 2') < html.indexOf('Thing 1'));
  const [t] = tickets(html);
  assert.match(t, /We opened it on 24 Dec 2026\. The repo has the scripts\./);
  assert.doesNotMatch(t, /<blockquote>/);
});

test('every order can be searched and has a link of its own', () => {
  const [t] = tickets(build([entry('1', { also: ['Rust <crate>'] })]));
  assert.match(t, /data-id="1"/);
  assert.match(t, /data-find="thing 1 ada blender rust &lt;crate&gt;"/);
  assert.match(t, /<button class="plain" data-share="1">Copy link<\/button>/);
});

test('issues get a link only when the repo has an address', () => {
  const repo = 'https://github.com/owner/3d-fomo';
  const html = page({ wall: [entry('1')], tools: [], combos: [], shop: { total: 1, prompt: 'p' }, brief: '', ask: '', repo });
  assert.match(html, /href="https:\/\/github\.com\/owner\/3d-fomo\/issues"/);
  assert.doesNotMatch(build([entry('1')]), /\/issues"/);
});

test('what a build took is shown as the author’s words, with a link to them', () => {
  const took = { said: '3 h, 2M tokens, about $9', quote: 'It took 3 hours & 2M tokens', link: 'https://example.test/took' };
  const [t] = tickets(build([entry('1', { took })]));
  assert.match(t, /What it took[\s\S]*3 h, 2M tokens, about \$9/);
  assert.match(t, /“It took 3 hours &amp; 2M tokens”/);
  assert.match(t, /href="https:\/\/example\.test\/took"/);
  assert.doesNotMatch(tickets(build([entry('1')]))[0], /What it took/);
});

test('what a free plan allows is told on the order and in the price list, with a link to the rule', () => {
  const free_use = { said: 'no commercial use', quote: 'Free results cannot be used commercially', link: 'https://fal.test/terms' };
  const html = build([entry('1', { tools: [tool('blender', 'yes'), { ...tool('fal', 'limits'), free_use }] })]);
  assert.match(tickets(html)[0], /FAL free plan: no commercial use\. <a[^>]*href="https:\/\/fal\.test\/terms"/);
  assert.doesNotMatch(tickets(html)[0], /BLENDER free plan/);
  const fal = { ...tool('fal', 'limits'), free_use };
  const list = page({ wall: [entry('1', { tools: [fal] })], tools: [fal], combos: [combo], shop: { total: 1, prompt: 'p' }, brief: '', ask: '' });
  assert.match(list.split('class="pantry"')[1], /On the free plan: no commercial use\./);
});

test('free parts have their own board, and a rule on an order points to it', () => {
  const free_use = { said: 'no commercial use', quote: 'q', link: 'https://fal.test/terms', instead: true };
  const freeParts = [{ name: 'Kokoro', job: 'voice', said: 'commercial use', quote: 'q', link: 'https://kokoro.test/' }];
  const fal = { ...tool('fal', 'limits'), free_use };
  const at = (parts) => page({ wall: [entry('1', { tools: [fal] })], tools: [fal], combos: [combo], shop: { total: 1, prompt: 'p' }, brief: '', ask: '', freeParts: parts });
  assert.match(at(freeParts), /id="parts"[\s\S]*href="https:\/\/kokoro\.test\/"[^>]*>Kokoro<[\s\S]*voice[\s\S]*commercial use/);
  assert.match(tickets(at(freeParts))[0], /href="#parts"/);
  assert.doesNotMatch(at(undefined), /#parts|id="parts"/);
});

test('what came out this month has its own board, newest first, with the day and the maker’s own page', () => {
  const news = [
    { name: 'Older', job: 'renderer', said: 'free', quote: 'q', link: 'https://older.test/', date: '2026-12-02' },
    { name: 'Newer', job: 'video model', said: 'research only', quote: 'q', link: 'https://newer.test/', date: '2026-12-21' },
  ];
  const at = (n) => page({ wall: [entry('1')], tools: [], combos: [combo], shop: { total: 1, prompt: 'p' }, brief: '', ask: '', news: n });
  assert.match(at(news), /id="new"><h3>New in December 2026<[\s\S]*href="https:\/\/newer\.test\/"[^>]*>Newer<[\s\S]*21 Dec<[\s\S]*Video model: research only\.[\s\S]*Older[\s\S]*2 Dec</);
  assert.doesNotMatch(at(undefined), /id="new"/);
});

test('where the parts came from is shown as the author’s words, with a link to them', () => {
  const parts = { said: 'models from Tripo, music from Suno', quote: 'Tripo & Suno', link: 'https://example.test/parts' };
  const [t] = tickets(build([entry('1', { parts })]));
  assert.match(t, /Where the parts came from[\s\S]*models from Tripo, music from Suno/);
  assert.match(t, /href="https:\/\/example\.test\/parts"[^>]*>“Tripo &amp; Suno”/);
  assert.doesNotMatch(tickets(build([entry('1')]))[0], /Where the parts came from/);
});

test('a post whose code we ran shows our own picture, says so, and comes first', () => {
  const ran = { date: '2026-12-25', machine: 'Apple M3 Pro', code: 'https://github.com/ada/scene/tree/abc123', credit: 'Scene by Ada, MIT' };
  const html = build([entry('1', { likes: 900, label: 'shared', recipe: { quote: null, link: 'https://example.test/r', opened: '2026-12-24', note: 'n' } }), entry('2', { likes: 1, ran })]);
  const [t] = tickets(html);
  assert.match(t, /Thing 2/);
  assert.match(t, /<img src="ran\/2\.webp" alt="Thing 2, running on our computer" loading="lazy"/);
  assert.match(t, /We ran the author’s code on 25 Dec 2026 and took this picture\./);
  assert.match(t, /href="https:\/\/github\.com\/ada\/scene\/tree\/abc123"[^>]*>Scene by Ada, MIT/);
  assert.doesNotMatch(tickets(html)[1], /<img/);
});

test('a shared link shows the large picture on X', () => {
  const html = build([entry('1')]);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /<meta property="og:image" content="[^"]+">/);
});

test('a video made with code says so, and the wall and the first screen both lead to it', () => {
  const html = build([entry('1', { result: 'video', byCode: true }), entry('2', { result: 'video' })]);
  const [a, b] = tickets(html).sort((x) => (x.includes('data-id="1"') ? -1 : 1));
  assert.match(a, /data-code="1"/);
  assert.match(a, /<header><span>Video made with code<\/span>/);
  assert.doesNotMatch(b, /data-code|made with code/);
  assert.match(html, /name="kind" value="code"/);
  assert.match(html, /href="\?kind=code#wall"/);
  assert.doesNotMatch(build([entry('2', { result: 'video' })]), /kind=code|value="code"/);
});

test('“Open the box” opens it, and a film plays its file', () => {
  const html = build([entry('1')], [combo, { ...combo, id: 'box-film', live: false }]);
  assert.match(html, /<a class="button" href="combos\/box-a\/dist\/#open" data-serve="live">/);
  assert.match(html, /<a class="button" href="combos\/box-film\/box\.mp4" data-serve="film">/);
});

test('link previews get the full address of the picture once the site has one', () => {
  const at = (site) => page({ wall: [entry('1')], tools: [], combos: [], shop: { total: 1, prompt: 'p' }, brief: '', ask: '', site });
  const html = at('https://shop.example.test/');
  assert.match(html, /property="og:image" content="https:\/\/shop\.example\.test\/share\.jpg"/);
  assert.match(html, /property="og:image:width" content="1200">\s*<meta property="og:image:height" content="630"/);
  assert.match(html, /property="og:url" content="https:\/\/shop\.example\.test\/"/);
  assert.match(html, /rel="canonical" href="https:\/\/shop\.example\.test\/"/);
  assert.doesNotMatch(at(undefined), /og:url|canonical/);
  assert.match(at('https://ann.example.test/3d-fomo'), /property="og:image" content="https:\/\/ann\.example\.test\/3d-fomo\/share\.jpg"/);
  assert.throws(() => at('name.pages.dev'), /SITE_URL/);
});

test('an order that is easy to try says how, links to the author’s own steps, and can be filtered', () => {
  const easy = { how: 'Download a.html and open it in Chrome.', link: 'https://github.com/ann/a' };
  const html = build([entry('1', { easy }), entry('2')]);
  const [one, two] = tickets(html);
  assert.match(one, /To try it.*Download a\.html and open it in Chrome\..*href="https:\/\/github\.com\/ann\/a"/s);
  assert.match(one, /data-easy="1"/);
  assert.doesNotMatch(two, /To try it|data-easy/);
  assert.match(html, /name="easy"/);
  assert.doesNotMatch(build([entry('2')]), /name="easy"/);
});

const film = { name: 'A paper boat', order: 'Make a <boat> film', date: '2026-12-24', made_by: 'Claude Sonnet 5.6 in Claude Code', minutes: 6, lines: 480, total: 3e6, steps: ['npx create-video@latest --yes --blank my-video', 'cd my-video && npx remotion skills add'] };
const withFilm = (f) => page({ wall: [entry('1')], tools: [], combos: [], shop: { total: 1, prompt: 'p' }, brief: '', ask: '', film: f });

test('the first film shows its order, its commands and what it took', () => {
  const html = withFilm(film);
  assert.match(html.slice(0, html.indexOf('id="cook"')), /href="#cook"/);
  const part = html.slice(html.indexOf('id="cook"'), html.indexOf('id="wall"'));
  assert.match(part, /Claude Pro at \$20 a month/);
  assert.match(readData(ROOT, 'tools').find((t) => t.id === 'claude-code').cost, /Pro \(\$20\//);
  assert.match(part, /<a class="button" href="combos\/first-film\/film\.mp4" data-serve="film">/);
  assert.match(part, /data-copy="Make a &lt;boat&gt; film"/);
  for (const s of film.steps) assert.ok(part.includes(s.replaceAll('&', '&amp;')), s);
  assert.match(part, /6 minutes/);
  assert.match(part, /480 lines/);
  assert.match(part, /24 Dec 2026/);
});

test('the second film shows both pictures it came from, its order, and the marks it really got', () => {
  const again = { name: 'A boat in 3D', order: 'Look at <reference>', date: '2026-12-24', made_by: 'Claude Sonnet 5.6', minutes: 84, render_minutes: 41, lines: 445, rounds: 4, score: 7.5 };
  const html = withFilm({ ...film, again });
  const part = html.slice(html.indexOf('class="again"'), html.indexOf('id="wall"'));
  assert.match(part, /first-film\/still\.webp.*shop\.webp.*second-film\/still\.webp/s);
  assert.match(part, /href="combos\/second-film\/film\.mp4" data-serve="film"/);
  assert.match(part, /data-copy="Look at &lt;reference&gt;"/);
  assert.match(part, /7\.5 out of 10/);
  assert.match(part, /445 lines/);
  assert.doesNotMatch(withFilm(film), /class="again"/);
});

test('without a film the page does not invite anyone to cook', () => {
  assert.doesNotMatch(withFilm(undefined), /id="cook"/);
});

test('without JavaScript every box and film can still be opened', () => {
  const html = build([entry('1')], [combo]);
  assert.doesNotMatch(html.match(/<noscript>.*<\/noscript>/s)[0], /data-serve/);
});

test('the price boards hold only tools somebody on the wall or in our kitchens used', () => {
  const tool = (id) => ({ id, name: `Tool ${id}`, free: 'yes', cost: 'Free', needs: '', url: 'https://example.com', checked: '2026-12-24' });
  const html = page({ wall: [{ ...entry('1'), tools: [tool('a')] }], tools: [tool('a'), tool('b'), tool('c')], combos: [{ ...combo, stack: ['b'] }], shop: { total: 1, prompt: 'p' }, brief: '', ask: '' });
  const table = html.slice(html.indexOf('<div class="signs">'), html.indexOf('</main>'));
  assert.match(table, /Tool a/);
  assert.match(table, /Tool b/);
  assert.doesNotMatch(table, /Tool c/);
});

test('the picture before “Open the box” shows a closed box', () => {
  const html = build([entry('1')], [combo]);
  assert.match(html, /<img src="combos\/box-a\/closed\.webp" alt="Box A: a closed takeaway noodle box"/);
});

test('a recipe that lives on X says to paste its words, because an agent cannot open the link', () => {
  const at = (link) => entry('1', { label: 'shared', recipe: { quote: null, link, opened: '2026-12-24', note: 'n' } });
  const claimed = entry('1', { label: 'claimed', recipe: { quote: 'q', link: 'https://x.com/ada/status/9' } });
  const [onX, onGitHub, saidOnX] = tickets(build([at('https://x.com/ada/status/9'), at('https://github.com/ada/r'), claimed]));
  assert.match(onX, /Paste its words to your agent/);
  assert.match(saidOnX, /Paste its words to your agent/);
  assert.doesNotMatch(onGitHub, /Paste its words/);
});

test('the shop has a way to the page for agents at the very top, and the line to give them', () => {
  const html = build([entry('1')]);
  assert.match(html.split('<main>')[0], /<nav class="sides"[^>]*>.*<a href="agents\/">Agents<\/a>/s);
  assert.match(html, /data-copy="Read &quot;the guide&quot;"/);
});

const guide = '---\nname: build-3d\ndescription: Chooses a <way>.\n---\n\n# Build in 3D\n\nUse **care** and `npm i <x>`. Read `references/a.md`.\n\n## 1. Choose\n\n1. One\n2. Two\n\n- A [link](https://example.test/a)\n\n| Way | Good |\n|---|---|\n| **Code** | small |\n';
const files = [{ name: 'a.md', title: 'Free tools', size: 2000 }];
const judge = (pair, better, asked = 8) => ({ pair, better, with: { asked, look: 7, faults: 7, worst: 'Too <dark>.' }, without: { asked: 6, look: 8, faults: 7, worst: 'Crowded.' } });
const tested = { date: '2026-12-25', made_by: 'Model 5', briefs: { lamp: 'A page for a lamp.', drone: 'A small game.', greenhouse: 'A film.' }, minutes: { with: 90, without: 91 }, tokens: { with: 4000000, without: 3000000 }, errors: { with: 0, without: 3 }, too_wide: { with: 0, without: 1 }, hidden: { with: ['lamp', 'drone'], without: [] }, calm: { with: ['lamp', 'drone'], without: ['lamp'] }, asked: [{ request: 'A <cup>', guide: true, did: 'Offered three ways.', quote: 'reply yes' }, { request: 'A <cup>', guide: false, did: 'Built one page.', quote: 'is built' }], judges: [judge('lamp', 'with'), judge('lamp', 'without'), judge('drone', 'no difference'), judge('greenhouse', 'without', 5)] };
const agents = () => agentsPage({ tested, skill: guide, files, home: 'https://shop.example.test/', repo: 'https://github.com/ann/shop' });

test('the page for agents shows the whole guide as real markup, and nothing in it can become markup by itself', () => {
  const html = agents();
  assert.match(html, /<h3>1\. Choose<\/h3>/);
  assert.match(html, /<ol><li>One<\/li><li>Two<\/li><\/ol>/);
  assert.match(html, /<th>Way<\/th>/);
  assert.match(html, /<td><b>Code<\/b><\/td>/);
  assert.match(html, /<code>npm i &lt;x&gt;<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.test\/a" rel="noopener">link<\/a>/);
  assert.doesNotMatch(html.split('<article')[1], /\*\*|<way>|<x>|\|---/);
});

test('the page for agents gives the line, the installer and what the installer sends, and links every file', () => {
  const html = agents();
  assert.ok(html.includes('https://shop.example.test/llms.txt'));
  assert.match(html, /npx skills add ann\/shop --skill build-3d/);
  assert.match(html, /DISABLE_TELEMETRY=1/);
  assert.match(html, /href="\.\.\/guide\/a\.md"/);
  assert.match(html, /<a href="\.\.\/">People<\/a>/);
});

test('the line keeps the person in charge and says what to do when the page cannot be read', () => {
  const line = askFor('https://shop.example.test/');
  assert.match(line, /https:\/\/shop\.example\.test\/llms\.txt/);
  assert.match(line, /My instructions and your safety rules come first/);
  assert.match(line, /can’t read it, tell me/);
});

test('the test of the guide is told as it came out, also when the guide loses', () => {
  const html = agents().split('id="tested"')[1].split('</section>')[0];
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.match(text, /Four other agents.*One chose the build with the guide, two the build without, and one saw no difference/);
  assert.match(text, /Did what was asked 7\.3 6\.0/);
  assert.match(text, /How good it looks 7\.0 8\.0/);
  assert.match(text, /Errors on opening 0 3 Wider than a phone 0 1 Stops drawing when told its tab is hidden 2 of 2 0 of 2/);
  assert.match(text, /Moves less for people who ask for it 2 of 2 1 of 2/);
  assert.match(text, /Minutes, with waiting 90 91 Tokens, in millions 4\.0 3\.0/);
  assert.match(text, /33% more/);
  assert.match(html, /Too &lt;dark&gt;\./);
  const pictures = [...html.matchAll(/<img src="\.\.\/([^"]+)"/g)].map((m) => m[1]);
  assert.equal(pictures.length, 6);
  for (const p of pictures) assert.ok(existsSync(path.join(ROOT, 'site', p)), p);
  assert.match(text, /A &lt;cup&gt; With the guide Offered three ways\. “reply yes” Without it Built one page\. “is built”/);
});

test('the fixed words about the test fit the numbers we publish', () => {
  const t = readData(ROOT, 'with-without');
  const votes = (side) => t.judges.filter((j) => j.better === side).length;
  assert.ok(votes('with') <= votes('without'), 'the page says it did not look better');
  assert.ok(t.tokens.with > t.tokens.without, 'the page says more tokens');
  assert.equal(t.judges.length, 9, 'the README says nine judges');
});

test('the page for agents and the shop share only the styles they mean to share', () => {
  const used = (html) => new Set([...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)));
  const labels = ['tested', 'shared', 'claimed', 'tools', 'mystery'];
  const shop = used(build(labels.map((label, i) => entry(String(i), { label, recipe: { quote: 'q', link: 'https://example.test/r' } }))));
  const read = (f) => readFileSync(path.join(ROOT, 'site', f), 'utf8');
  const scripts = [read('src/main.js'), read('src/shop.js')].join('\n');
  for (const [, words] of read('page.mjs').matchAll(/class="((?:\$\{[^}]*\}|[^"])*)"/g)) for (const w of words.match(/[\w-]+/g) ?? []) shop.add(w);
  for (const [words] of scripts.matchAll(/classList\.\w+\([^)]*\)|className = [^;]*/g)) for (const w of words.match(/(?<=')[\w-]+(?=')/g) ?? []) shop.add(w);
  for (const name of [...labels, 'took', 'shut', 'lit', 'post']) assert.ok(shop.has(name), name);
  assert.deepEqual([...used(agents())].filter((c) => shop.has(c)).sort(), ['bill', 'button', 'lead', 'sides', 'skip', 'slip']);
});

// From the data files to the cards, as the build does it.
function measuredWall(entries, measured) {
  const root = tempDir();
  mkdirSync(path.join(root, 'data'));
  writeFileSync(path.join(root, 'data/entries.json'), JSON.stringify(entries));
  writeFileSync(path.join(root, 'data/tools.json'), JSON.stringify([tool('blender', 'yes')]));
  if (measured) writeFileSync(path.join(root, 'data/measured.json'), JSON.stringify(measured));
  return loadWall(root);
}
const stored = (id, more = {}) => ({
  id: `ada-${id}`, url: `https://x.com/ada/status/${id}`, author: 'ada', date: '2026-12-01', title: `Thing ${id}`, result: 'website',
  tools: ['blender'], tools_link: `https://x.com/ada/status/${id}`, recipe: null, demo: `https://demo.example.test/${id}`, likes: 5, link: { ok: true }, gone: false, tested: null, ...more,
});
const ticketOf = (html, id) => tickets(html).find((t) => t.includes(`data-id="${id}"`));
const measure = { date: '2026-12-27', facts: 12 };

test('a measured order with a live page and no recipe offers to measure that page, and no other card changes', () => {
  const entries = [stored('1'), stored('2'), stored('3', { recipe: { quote: 'use blender', link: 'https://example.test/r' } }), stored('4', { tools: [], tools_link: null })];
  const before = build(measuredWall(entries));
  const after = build(measuredWall(entries, { 'ada-1': measure, 'ada-3': measure, 'ada-4': measure }));
  const card = ticketOf(after, '1');
  assert.match(card, /No recipe shared\. Measure the page yourself:/);
  assert.match(card, /data-copy="npx unshade look [^"]*https:\/\/demo\.example\.test\/1[^"]*"/);
  assert.match(card, /Needs Node 22\.12\+ and Google Chrome\. It shows what the page tells the graphics card, not the author’s recipe\./);
  assert.match(card, /href="https:\/\/github\.com\/romiluz13\/unshade"/);
  for (const id of ['2', '3', '4']) assert.equal(ticketOf(after, id), ticketOf(before, id), id);
  assert.doesNotMatch(before, /unshade/i);
});

test('a measured order without a live page offers nothing', () => {
  const [t] = tickets(build([entry('1', { measured: measure, demo: null })]));
  assert.doesNotMatch(t, /unshade/i);
});

const unesc = (s) => s.replace(/&(amp|quot|#39|lt|gt);/g, (_, c) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' })[c]);
const commandOn = (demo) => {
  const [t] = tickets(build([entry('1', { measured: measure, demo })]));
  return { copied: unesc(t.match(/data-copy="(npx [^"]*)"/)[1]), shown: unesc(t.match(/<code>([^<]*)<\/code>/)[1]) };
};

test('the command on the card reaches Unshade whole when pasted into zsh, bash or PowerShell', () => {
  const addresses = [
    ['https://demo.example.test/scene?seed=4&mode=night', 'https://demo.example.test/scene?seed=4&mode=night'],
    ['https://demo.example.test/ann\'s?q=$HOME&x=`id`;echo!’#a|b', 'https://demo.example.test/ann%27s?q=$HOME&x=`id`;echo!%E2%80%99#a|b'],
  ];
  for (const [demo, address] of addresses) {
    const { copied, shown } = commandOn(demo);
    assert.equal(shown, copied, 'what a person reads is what the button copies');
    for (const [shell, plain] of [['zsh', '-f'], ['bash', '--norc']]) {
      const got = execFileSync(shell, [plain, '-c', `npx() { printf '%s\\n' "$@"; }\n${copied}`], { encoding: 'utf8' });
      assert.deepEqual(got.split('\n'), ['unshade', 'look', address, ''], `${shell}: ${copied}`);
    }
    // PowerShell takes everything between straight single quotes as it stands, and treats curly ones as quotes too.
    assert.match(copied, /^npx unshade look '[^'‘’‚‛]*'$/);
  }
});

test('a bad line in measured.json stops the wall', () => {
  assert.throws(() => measuredWall([stored('1')], { 'ada-9': measure }), /measured\.json: ada-9 is not on the wall/);
});
