import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, tall, pick, postIn, toSearch, fromSearch } from '../site/src/find.mjs';

const order = (id, more = {}) => ({ id, kind: 'video', label: 'tools', free: false, tools: ['blender'], text: 'a squirrel runs ada blender', ...more });
const squirrel = order('2135352552531108343', { label: 'shared', free: true });
const game = order('2131539183445446770', { kind: 'game', tools: ['three'], text: 'a small racing game bob three.js' });
const ids = (f) => pick([squirrel, game], f).map((o) => o.id);

test('a pasted link finds its post, in every form X hands out', () => {
  for (const link of [
    'https://x.com/ada/status/2135352552531108343',
    'https://twitter.com/ada/status/2135352552531108343?s=20&t=abc',
    ' x.com/i/status/2135352552531108343/video/1 ',
    'https://mobile.x.com/i/web/status/2135352552531108343',
    '2135352552531108343',
  ]) assert.deepEqual(ids({ q: link }), [squirrel.id], link);
});

test('a pasted link wins over the other filters', () => {
  assert.deepEqual(ids({ q: 'https://x.com/ada/status/2135352552531108343', kind: 'game', tool: 'three' }), [squirrel.id]);
});

test('a link we do not have finds nothing, and is known to be a link', () => {
  assert.deepEqual(ids({ q: 'https://x.com/ada/status/1' }), []);
  assert.equal(postIn('https://x.com/ada/status/1'), '1');
  assert.equal(postIn('blender 2026'), null);
});

test('words match in any order and any case, and all of them must be there', () => {
  assert.deepEqual(ids({ q: 'BLENDER squirrel' }), [squirrel.id]);
  assert.deepEqual(ids({ q: 'squirrel game' }), []);
  assert.deepEqual(ids({ q: '@bob' }), [game.id]);
  assert.deepEqual(ids({ q: '  ' }), [squirrel.id, game.id]);
});

test('filters narrow the wall together', () => {
  assert.deepEqual(ids({ kind: 'game' }), [game.id]);
  assert.deepEqual(ids({ tool: 'blender' }), [squirrel.id]);
  assert.deepEqual(ids({ shared: true }), [squirrel.id]);
  assert.deepEqual(ids({ free: true, kind: 'game' }), []);
  assert.deepEqual(pick([squirrel, order('4', { easy: true })], { easy: true }).map((o) => o.id), ['4']);
});

test('mysteries stay out until asked for', () => {
  const odd = order('3', { label: 'mystery' });
  assert.deepEqual(pick([odd], {}), []);
  assert.deepEqual(pick([odd], { mystery: true }), [odd]);
});

test('the address carries the filters there and back, and is empty when nothing is chosen', () => {
  assert.equal(toSearch({ q: '', kind: '', tool: '', shared: false, free: false }), '');
  assert.equal(toSearch({ q: 'red car', kind: 'game', shared: true }), '?q=red+car&kind=game&shared=1');
  const f = { q: 'a & b', kind: 'video', tool: 'three', shared: true, free: true, easy: true, mystery: false };
  assert.deepEqual(fromSearch(toSearch(f)), f);
  assert.deepEqual(fromSearch('?utm_source=x'), { q: '', kind: '', tool: '', shared: false, free: false, easy: false, mystery: false });
});

test('videos made with code are their own choice, and stay among the videos', () => {
  const film = order('3', { code: true });
  const found = (f) => pick([squirrel, game, film], f).map((o) => o.id);
  assert.deepEqual(found({ kind: 'code' }), [film.id]);
  assert.deepEqual(found({ kind: 'video' }), [squirrel.id, film.id]);
  assert.equal(fromSearch('?kind=code').kind, 'code');
});

test('each order goes to the shortest column, from left to right', () => {
  assert.deepEqual(deal([10, 10, 10, 10], 3), [0, 1, 2, 0]);
  assert.deepEqual(deal([30, 10, 10, 10, 10], 3), [0, 1, 2, 1, 2]);
});

test('more orders never move the first ones, even when a post has grown', () => {
  assert.deepEqual(deal([90, 10, 10, 10, 10], 3, [2, 0, 1]), [2, 0, 1, 0, 1]);
});

test('an X post says how tall it is, and nobody else can', () => {
  const message = (origin, method, height) => ({ origin, data: { 'twttr.embed': { method, params: [{ height }] } } });
  assert.equal(tall(message('https://platform.twitter.com', 'twttr.private.resize', 512)), 512);
  assert.equal(tall(message('https://evil.example', 'twttr.private.resize', 512)), 0);
  assert.equal(tall(message('https://platform.twitter.com', 'twttr.private.results')), 0);
  assert.equal(tall({ origin: 'https://platform.twitter.com', data: 'hello' }), 0);
});

test('no address can load posts from X before the visitor asks', () => {
  assert.ok(!fromSearch('?posts=1').posts);
  assert.equal(toSearch({ ...fromSearch(''), posts: true }), '');
});
