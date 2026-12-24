import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadWall } from '../lib/load.mjs';
import { boards } from '../site/page.mjs';
import { ROOT } from '../lib/root.mjs';

const tools = [
  { id: 'blender', name: 'Blender', kind: 'engine', free: 'yes', cost: 'Free.', install: null, needs: 'macOS 13 or later' },
  { id: 'fal', name: 'fal', kind: 'service', free: 'no', cost: 'Billed per output.', install: 'claude mcp add fal', needs: null },
];
const entry = {
  id: 'ann-1', url: 'https://x.com/ann/status/1', author: 'ann', date: '2026-12-01', title: 'A scene',
  result: 'video', tools: ['blender', 'fal'], tools_link: 'https://x.com/ann/status/1', recipe: null, demo: null,
  likes: 1, seen_at: '2026-12-24', link: { ok: null, checked: null, fails: 0 }, gone: false, tested: null,
};
const wall = (entries) => {
  const root = mkdtempSync(path.join(tmpdir(), 'fomo-'));
  mkdirSync(path.join(root, 'data'));
  writeFileSync(path.join(root, 'data/entries.json'), JSON.stringify(entries));
  writeFileSync(path.join(root, 'data/tools.json'), JSON.stringify(tools));
  return root;
};

test('entries come back labelled, with tools resolved and needs derived', () => {
  const [loaded] = loadWall(wall([entry]));
  assert.equal(loaded.label, 'tools');
  assert.deepEqual(loaded.tools.map((t) => t.name), ['Blender', 'fal']);
  assert.deepEqual(loaded.needs, {
    installs: [{ id: 'fal', name: 'fal', line: 'claude mcp add fal' }],
    paid: [{ id: 'fal', name: 'fal', free: 'no', cost: 'Billed per output.' }],
    hardware: [{ id: 'blender', name: 'Blender', line: 'macOS 13 or later' }],
  });
});

test('any problem throws an error that names it', () => {
  assert.throws(() => loadWall(wall([{ ...entry, tools: ['ghost'] }])), /ann-1: unknown tool "ghost"/);
});

test('a broken data file throws an error that names the file', () => {
  const root = wall([entry]);
  writeFileSync(path.join(root, 'data/entries.json'), '{');
  assert.throws(() => loadWall(root), /data\/entries\.json/);
});

test('hidden entries are validated but left off the wall', () => {
  const hidden = { ...entry, id: 'ann-2', url: 'https://x.com/ann/status/2', hidden: 'authorship disputed' };
  assert.deepEqual(loadWall(wall([entry, hidden])).map((e) => e.id), ['ann-1']);
  assert.throws(() => loadWall(wall([{ ...hidden, date: 'soon' }])), /ann-2: bad date/);
});

test('a recipe we opened ourselves carries the real link, our note and the day', () => {
  const root = wall([entry]);
  const check = { link: 'https://github.com/ann/scene', opened: '2026-12-24', note: 'The repo has the scene scripts.' };
  writeFileSync(path.join(root, 'data/recipe-checks.json'), JSON.stringify({ 'ann-1': check }));
  const [loaded] = loadWall(root);
  assert.equal(loaded.label, 'shared');
  assert.deepEqual(loaded.recipe, { quote: null, ...check });
});

test('a recipe check for an order that is not on the wall is refused', () => {
  const root = wall([entry]);
  writeFileSync(path.join(root, 'data/recipe-checks.json'), JSON.stringify({ 'bob-2': { link: 'https://example.test', opened: '2026-12-24', note: 'x' } }));
  assert.throws(() => loadWall(root), /bob-2/);
});

test('a badly written recipe check is refused', () => {
  const good = { link: 'https://github.com/ann/scene', opened: '2026-12-24', note: 'The repo has the scene scripts.' };
  for (const bad of [{ link: 'javascript:alert(1)' }, { opened: 'soon' }, { note: '' }, { note: '<b>x</b>' }]) {
    const root = wall([entry]);
    writeFileSync(path.join(root, 'data/recipe-checks.json'), JSON.stringify({ 'ann-1': { ...good, ...bad } }));
    assert.throws(() => loadWall(root), /recipe-checks\.json: ann-1/, JSON.stringify(bad));
  }
});

test('a post that is gone leaves the wall', () => {
  assert.deepEqual(loadWall(wall([{ ...entry, gone: true }])), []);
});

for (const file of ['took', 'parts']) test(`the author’s words in ${file}.json join their order, and a badly written one is refused`, () => {
  const good = { said: '3 h', quote: 'It took 3 hours', link: 'https://x.com/ann/status/1' };
  const load = (facts) => {
    const root = wall([entry]);
    writeFileSync(path.join(root, `data/${file}.json`), JSON.stringify(facts));
    return loadWall(root);
  };
  assert.deepEqual(load({ 'ann-1': good })[0][file], good);
  assert.throws(() => load({ 'bob-2': good }), new RegExp(`${file}\\.json: bob-2 is not on the wall`));
  for (const bad of [{ said: '' }, { said: '<b>3 h</b>' }, { quote: '' }, { quote: 'word '.repeat(25) }, { link: 'javascript:alert(1)' }]) {
    assert.throws(() => load({ 'ann-1': { ...good, ...bad } }), new RegExp(`${file}\\.json: ann-1`), JSON.stringify(bad));
  }
});

test('a badly written free part stops the wall', () => {
  const good = { name: 'Kenney', job: 'models', said: 'commercial use, no credit', quote: 'You are free to use them', link: 'https://kenney.nl/support' };
  const load = (part) => {
    const root = wall([entry]);
    writeFileSync(path.join(root, 'data/free-parts.json'), JSON.stringify([part]));
    return loadWall(root);
  };
  assert.equal(load(good).length, 1);
  for (const bad of [{ name: '' }, { job: '' }, { said: '' }, { quote: 'word '.repeat(25) }, { link: 'kenney' }]) assert.throws(() => load({ ...good, ...bad }), /free-parts\.json: /, JSON.stringify(bad));
});

test('a first step joins only a recipe we opened, and a badly written one is refused', () => {
  const good = { how: 'Download a.html and open it in Chrome.', link: 'https://github.com/ann/a/blob/main/README.md' };
  const load = (easy, opened = true) => {
    const root = wall([entry]);
    if (opened) writeFileSync(path.join(root, 'data/recipe-checks.json'), JSON.stringify({ 'ann-1': { link: 'https://github.com/ann/a', opened: '2026-12-24', note: 'The full code.' } }));
    writeFileSync(path.join(root, 'data/easy.json'), JSON.stringify(easy));
    return loadWall(root);
  };
  assert.deepEqual(load({ 'ann-1': good })[0].easy, good);
  assert.throws(() => load({ 'ann-1': good }, false), /easy\.json: ann-1 has no recipe we opened/);
  for (const bad of [{ how: '' }, { how: '<b>x</b>' }, { link: 'javascript:alert(1)' }]) assert.throws(() => load({ 'ann-1': { ...good, ...bad } }), /easy\.json: ann-1/, JSON.stringify(bad));
});

test('the README counts what is really on the wall', () => {
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const real = loadWall(ROOT);
  assert.equal(Number(readme.match(/a wall of (\d+) of them/)?.[1]), real.length);
  assert.equal(Number(readme.match(/We opened (\d+) recipes/)?.[1]), real.filter((e) => e.label === 'shared').length);
});

test('the loading photo of the shop shows the numbers of today’s wall', () => {
  const photo = JSON.parse(readFileSync(path.join(ROOT, 'site/shop/photo.json'), 'utf8'));
  assert.deepEqual(photo, boards(loadWall(ROOT)), 'The menu boards changed. Run: npm run build && npm run photo && npm run build');
});

test('a post counts as run by us only with a picture, a day, a machine, pinned code and a credit', () => {
  const good = { date: '2026-12-25', machine: 'Apple M3 Pro', code: 'https://github.com/ann/scene/tree/b4275dbf083d09f5ef69ba8dae4ea31a2de9ea87', credit: 'Scene by Ann, MIT' };
  const load = (ran, picture = true) => {
    const root = wall([entry]);
    mkdirSync(path.join(root, 'site/ran'), { recursive: true });
    if (picture) writeFileSync(path.join(root, 'site/ran/1.webp'), 'x');
    writeFileSync(path.join(root, 'data/ran.json'), JSON.stringify(ran));
    return loadWall(root);
  };
  assert.deepEqual(load({ 'ann-1': good })[0].ran, good);
  assert.throws(() => load({ 'ann-1': good }, false), /ran\.json: ann-1 .*site\/ran\/1\.webp/);
  assert.throws(() => load({ 'bob-2': good }), /ran\.json: bob-2 is not on the wall/);
  for (const bad of [{ date: 'soon' }, { machine: '' }, { credit: '' }, { code: 'https://github.com/ann/scene' }, { code: 'javascript:alert(1)' }]) {
    assert.throws(() => load({ 'ann-1': { ...good, ...bad } }), /ran\.json: ann-1/, JSON.stringify(bad));
  }
});

test('a video counts as made with code only on its author’s words, and only a video can', () => {
  const good = { quote: 'All code, even the sound', link: 'https://x.com/ann/status/1' };
  const load = (byCode, more = {}) => {
    const root = wall([{ ...entry, result: 'video', ...more }]);
    writeFileSync(path.join(root, 'data/by-code.json'), JSON.stringify(byCode));
    return loadWall(root);
  };
  assert.equal(load({ 'ann-1': good })[0].byCode, true);
  assert.equal(load({})[0].byCode, undefined);
  assert.throws(() => load({ 'bob-2': good }), /by-code\.json: bob-2 is not on the wall/);
  assert.throws(() => load({ 'ann-1': good }, { result: 'game' }), /by-code\.json: ann-1 is not a video/);
  for (const bad of [{ quote: '' }, { quote: 'w '.repeat(25) }, { link: 'x.com/a' }]) assert.throws(() => load({ 'ann-1': { ...good, ...bad } }), /by-code\.json: ann-1/, JSON.stringify(bad));
});
