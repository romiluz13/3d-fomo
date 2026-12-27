import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { validate, validateMeasured } from '../lib/validate.mjs';
import { tempDir } from './tmp.mjs';

const root = tempDir();
mkdirSync(path.join(root, 'combos', 'real'), { recursive: true });

const tools = [{ id: 'blender', name: 'Blender', kind: 'engine', free: 'yes' }];
const good = {
  id: 'ann-1', url: 'https://x.com/ann/status/1', author: 'ann', date: '2026-12-01', title: 'A scene',
  result: 'video', tools: ['blender'], tools_link: 'https://x.com/ann/status/1',
  recipe: { quote: 'render it twice', link: 'https://example.com/r' }, demo: null,
  likes: 1, seen_at: '2026-12-24', link: { ok: null, checked: null, fails: 0 }, gone: false, tested: null,
};
const problems = (change) => validate([{ ...good, ...change }], tools, { root });
const one = (change, pattern) => {
  const found = problems(change);
  assert.equal(found.length, 1, found.join('; '));
  assert.match(found[0], /^ann-1: /);
  assert.match(found[0], pattern);
};

test('a good entry has no problems', () => assert.deepEqual(problems({}), []));
test('unknown tool id', () => one({ tools: ['nope'] }, /unknown tool "nope"/));
test('stored label', () => one({ label: 'tested' }, /stored label/));
test('missing link', () => {
  one({ url: '' }, /missing link/);
  one({ tools_link: null }, /tools link/);
  one({ recipe: { quote: 'q', link: null } }, /recipe link/);
});
test('a link that is not http', () => one({ demo: 'javascript:alert(1)' }, /demo/));
test('quote of 25 words or more', () => one({ recipe: { ...good.recipe, quote: 'word '.repeat(25).trim() } }, /quote/));
test('duplicate url', () => {
  const found = validate([good, { ...good, id: 'ann-2', url: good.url + '/' }], tools, { root });
  assert.equal(found.length, 1);
  assert.match(found[0], /^ann-2: duplicate url/);
});
test('bad date', () => {
  one({ date: '2026-02-30' }, /bad date/);
  one({ date: 'yesterday' }, /bad date/);
});
test('tested without a real folder', () => {
  const tested = { folder: 'combos/real', date: '2026-12-24', machine: 'laptop' };
  assert.deepEqual(problems({ tested }), []);
  one({ tested: { ...tested, folder: 'combos/ghost' } }, /tested/);
  one({ tested: { ...tested, folder: undefined } }, /tested/);
  one({ tested: { ...tested, machine: '' } }, /tested/);
});
test('HTML in text', () => {
  one({ title: 'A <img src=x onerror=1> scene' }, /HTML in title/);
  one({ recipe: { ...good.recipe, quote: 'go <script>' } }, /HTML in quote/);
  assert.deepEqual(problems({ title: 'Cars < 3 > bikes' }), []);
});
test('title of 80 characters or more, unknown result', () => {
  one({ title: 'x'.repeat(80) }, /title/);
  one({ result: 'vibes' }, /result/);
});

test('an unfinished tag counts as HTML', () => one({ title: 'A <img src=x onerror=1' }, /HTML in title/));
test('tools that are not a list are a problem, not a crash', () => one({ tools: undefined }, /tools must be a list/));
test('a free-plan rule needs our line, the maker’s own words and their page', () => {
  const rule = { said: 'no commercial use', quote: 'Free results cannot be used commercially', link: 'https://t.test/terms' };
  const check = (free_use) => validate([], [{ id: 't', name: 'T', kind: 'service', free: 'limits', free_use }], { root });
  assert.deepEqual(check(rule), []);
  for (const bad of [{ said: '' }, { quote: '' }, { quote: 'word '.repeat(25) }, { link: 'terms' }]) assert.match(check({ ...rule, ...bad })[0], /^t: free_use /, JSON.stringify(bad));
});

test('a tool link that is not http, or an unknown kind or free value, is a problem', () => {
  const bad = (change) => validate([], [{ id: 't', name: 'T', url: null, source: null, kind: 'library', free: 'yes', ...change }], { root });
  assert.deepEqual(bad({}), []);
  assert.match(bad({ url: 'javascript:alert(1)' })[0], /^t: url is not an http link/);
  assert.match(bad({ kind: 'app' })[0], /^t: unknown kind "app"/);
  assert.match(bad({ free: true })[0], /^t: unknown free value "true"/);
});

test('hidden, when present, is a short plain reason', () => {
  assert.deepEqual(problems({ hidden: 'authorship disputed' }), []);
  for (const hidden of [true, '', '  ', 'x'.repeat(121), 'two\nlines', '<b>no</b>']) one({ hidden }, /hidden/);
});

test('a measurement counts only for an order on the wall with a live page, with a day and a number of facts', () => {
  const entries = [{ ...good, demo: 'https://demo.example.test/' }, { ...good, id: 'bob-2' }];
  const measure = { date: '2026-12-27', facts: 12 };
  const refused = (measured, pattern) => {
    const found = validateMeasured(measured, entries);
    assert.equal(found.length, 1, `${JSON.stringify(measured)}: ${found.join('; ')}`);
    assert.match(found[0], pattern);
  };
  assert.deepEqual(validateMeasured({ 'ann-1': measure }, entries), []);
  refused({ 'cat-3': measure }, /^measured\.json: cat-3 is not on the wall$/);
  refused({ 'bob-2': measure }, /^measured\.json: bob-2 has no live page$/);
  for (const date of ['2026-02-30', 'today', undefined]) refused({ 'ann-1': { ...measure, date } }, /^measured\.json: ann-1 date is not a date$/);
  for (const facts of [0, 1.5, '12', undefined]) refused({ 'ann-1': { ...measure, facts } }, /^measured\.json: ann-1 facts must be a whole number above 0$/);
});
