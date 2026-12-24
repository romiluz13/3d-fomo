import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { convert, importFile } from '../lib/import.mjs';

const tools = ['gpt-astra', 'blender', 'mcp-for-blender', 'three'].map((id) => ({ id, name: id, kind: 'library', free: 'yes' }));
const row = {
  url: 'https://x.com/ann/status/11', author: '@ann', date: '2026-12-01', likes: 5, seen_at: '2026-12-24',
  title: 'A scene', result_type: '3d_website', tools: ['GPT-6.3 Astra', 'Blender (MCP)'],
  tools_link: 'https://x.com/ann/status/11',
  recipe: { shared: true, quote: 'render it, then keep improving it', link: 'https://example.com/r' }, notes: '',
};
const run = (rows, options = {}) => convert(rows, { tools, ...options });
const one = (change, options) => run([{ ...row, ...change }], options).entries[0];

test('a researcher row becomes an entry', () => {
  assert.deepEqual(one({}), {
    id: 'ann-11', url: 'https://x.com/ann/status/11', author: 'ann', date: '2026-12-01', title: 'A scene',
    result: 'website', tools: ['gpt-astra', 'blender'], also: ['an MCP server for Blender'], tools_link: 'https://x.com/ann/status/11',
    recipe: { quote: 'render it, then keep improving it', link: 'https://example.com/r' }, demo: null,
    likes: 5, seen_at: '2026-12-24', link: { ok: null, checked: null, fails: 0 }, gone: false, tested: null,
  });
});

test('aliases of one tool merge into one id', () => {
  const names = ['GPT-6.3 Astra', 'Astra 6.3', 'Astra', 'Astra 6.3 (persistent mode, 48h)', 'Blender MCP', 'mcp-for-blender', 'Blender Cycles'];
  assert.deepEqual(one({ tools: names }).tools, ['gpt-astra', 'blender', 'mcp-for-blender']);
});

test('a name it cannot map is reported, not guessed', () => {
  const { entries, unmapped } = run([{ ...row, tools: ['three.js', 'custom engine', 'Claude or Codex'] }]);
  assert.deepEqual(entries[0].tools, ['three']);
  assert.deepEqual(unmapped, { 'custom engine': ['ann-11'], 'Claude or Codex': ['ann-11'] });
});

test('no recipe unless the author shared a quote and a link', () => {
  assert.equal(one({ recipe: { shared: false, quote: 'q', link: 'https://example.com' } }).recipe, null);
  assert.equal(one({ recipe: { shared: true, quote: 'q', link: null } }).recipe, null);
});

test('a quote rejected by hand is no recipe', () => {
  assert.equal(one({}, { rejected: { 'ann-11': 'only names tools' } }).recipe, null);
});

test('a long quote is cut under 25 words', () => {
  const quote = one({ recipe: { shared: true, quote: 'word '.repeat(40), link: 'https://example.com' } }).recipe.quote;
  assert.equal(quote, `${'word '.repeat(24).trim()}…`);
});

test('a live demo the researcher noted is kept', () => {
  assert.equal(one({ notes: 'No recipe. Live demo: https://example.com/play/' }).demo, 'https://example.com/play/');
});

test('importing twice changes nothing, and local edits survive', () => {
  const first = run([row]).entries;
  const edited = [{ ...first[0], tested: { folder: 'combos/x', date: '2026-12-24', machine: 'm' }, gone: true, link: { ok: false, checked: '2026-12-24', fails: 2 } }];
  const again = run([{ ...row, title: 'Corrected title' }], { previous: edited }).entries;
  assert.deepEqual(again, [{ ...edited[0], title: 'Corrected title' }]);
  assert.deepEqual(run([row], { previous: first }).entries, first);
});

test('a row the researcher removed is dropped and reported, unless we tested it', () => {
  const [entry] = run([row]).entries;
  const ours = { ...entry, id: 'ann-12', url: 'https://x.com/ann/status/12', tested: { folder: 'combos/x', date: '2026-12-24', machine: 'm' } };
  const { entries, dropped } = run([], { previous: [entry, ours] });
  assert.deepEqual(entries, [ours]);
  assert.deepEqual(dropped, ['ann-11']);
});

test('the same post twice is one entry', () => {
  assert.equal(run([row, { ...row, url: row.url + '/' }]).entries.length, 1);
});

test('importFile writes the wall data and keeps the hand rejections', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'fomo-'));
  mkdirSync(path.join(root, 'data'));
  writeFileSync(path.join(root, 'data/tools.json'), JSON.stringify(tools));
  writeFileSync(path.join(root, 'data/recipe-rejects.json'), JSON.stringify({ 'ann-11': 'only names tools' }));
  writeFileSync(path.join(root, 'demos.json'), JSON.stringify([row]));
  const report = importFile(path.join(root, 'demos.json'), root);
  const written = JSON.parse(readFileSync(path.join(root, 'data/entries.json'), 'utf8'));
  assert.equal(written[0].id, 'ann-11');
  assert.equal(written[0].recipe, null);
  assert.deepEqual(report.counts, { tested: 0, shared: 0, claimed: 0, tools: 1, mystery: 0 });
});

test('effort suffixes and long forms are the same tool', () => {
  const names = ['GPT-6.3 Astra (max)', 'GPT-6.2-Astra Ultra', 'MCP for Blender'];
  assert.deepEqual(one({ tools: names }).tools, ['gpt-astra', 'mcp-for-blender', 'blender']);
});

test('a hidden reason survives import', () => {
  const [first] = run([row]).entries;
  assert.equal(run([row], { previous: [{ ...first, hidden: 'by hand' }] }).entries[0].hidden, 'by hand');
  assert.ok(!('hidden' in first));
});

test('a row with a disputed maker comes in hidden, without repeating the accusation', () => {
  const reason = 'held back until we know who made it';
  assert.equal(one({ disputed: 'someone says it is not theirs' }).hidden, reason);
  assert.equal(one({ notes: 'Authorship disputed in replies.' }).hidden, reason);
});

test('names we have no record for are kept as text, and things that are not tools are not', () => {
  const row = { url: 'https://x.com/ann/status/77', author: '@ann', date: '2026-12-01', title: 'A scene', result_type: 'video', tools: ['Blender', 'Rust worldgen crate', 'open data', 'Blender + MCP', 'Sonnet 5.6 checkpoint (as claimed)'], seen_at: '2026-12-24' };
  const tools = ['blender', 'claude-sonnet', 'mcp-for-blender'].map((id) => ({ id }));
  const [e] = convert([row], { tools }).entries;
  assert.deepEqual(e.tools, ['blender', 'claude-sonnet']);
  assert.deepEqual(e.also, ['Rust worldgen crate', 'an MCP server for Blender']);
});

test('a tool we know by name but have no record for is still printed', () => {
  assert.deepEqual(one({ tools: ['Three.js', 'Rattle'] }).also, ['Rattle']);
});
