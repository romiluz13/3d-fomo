import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const entry = {
  id: 'ann-1', url: 'https://x.com/ann/status/1', author: 'ann', date: '2026-12-01', title: 'A scene',
  result: 'video', tools: [], tools_link: null, recipe: null, demo: null,
  likes: 1, seen_at: '2026-12-24', link: { ok: null, checked: null, fails: 0 }, gone: false, tested: null,
};
const site = (entries) => {
  const root = mkdtempSync(path.join(tmpdir(), 'fomo-'));
  mkdirSync(path.join(root, 'data'));
  writeFileSync(path.join(root, 'data/entries.json'), JSON.stringify(entries));
  writeFileSync(path.join(root, 'data/tools.json'), '[]');
  return root;
};
const run = (bin, root, ...args) =>
  spawnSync(process.execPath, [path.join(import.meta.dirname, '..', 'bin', bin), ...args], {
    encoding: 'utf8', env: { ...process.env, FOMO_ROOT: root },
  });

test('check exits 0 on a good wall', () => {
  const { status, stdout } = run('check.mjs', site([entry]));
  assert.equal(status, 0);
  assert.match(stdout, /1 entries, no problems/);
});

test('check exits 1 and lists the problems', () => {
  const { status, stderr } = run('check.mjs', site([{ ...entry, date: 'soon' }]));
  assert.equal(status, 1);
  assert.match(stderr, /ann-1: bad date "soon"/);
});

test('import reports counts and unmapped names', () => {
  const root = site([]);
  const file = path.join(root, 'demos.json');
  writeFileSync(file, JSON.stringify([{ ...entry, result_type: 'video', tools: ['mystery box'] }]));
  const { status, stdout } = run('import.mjs', root, file);
  assert.equal(status, 0);
  assert.match(stdout, /1 entries, 0 hidden; on the wall: tested 0, shared 0, claimed 0, tools 1, mystery 0/);
  assert.match(stdout, /unmapped "mystery box": ann-1/);
});

test('import without a file says how to call it', () => {
  const { status, stderr } = run('import.mjs', site([]));
  assert.equal(status, 1);
  assert.match(stderr, /npm run import -- FILE/);
});

test('add without a post link says how to call it', () => {
  const { status, stderr } = run('add.mjs', site([]));
  assert.equal(status, 1);
  assert.match(stderr, /npm run add -- POST_URL/);
});

test('add refuses a link that is not a post, without a stack trace', () => {
  const { status, stderr } = run('add.mjs', site([]), 'https://example.com/a');
  assert.equal(status, 1);
  assert.equal(stderr.trim(), 'not an X post link: https://example.com/a');
});

const offline = 'data:text/javascript,globalThis.fetch = async () => { throw new Error("offline"); };';
const answersEmpty = 'data:text/javascript,globalThis.fetch = async () => new Response(JSON.stringify({ hits: [] }));';
const refreshWith = (stub, root) =>
  spawnSync(process.execPath, ['--import', stub, path.join(import.meta.dirname, '..', 'bin', 'refresh.mjs')], {
    encoding: 'utf8', env: { ...process.env, FOMO_ROOT: root },
  });

test('refresh exits 1 and names each failed source', () => {
  const { status, stderr } = refreshWith(offline, site([entry]));
  assert.equal(status, 1);
  assert.match(stderr, /failed source, old data kept: X oEmbed: offline/);
  assert.match(stderr, /failed source, old data kept: Hacker News: offline/);
});

test('refresh exits 0 and says what it did when every source answers', () => {
  const { status, stdout } = refreshWith(answersEmpty, site([entry]));
  assert.equal(status, 0);
  assert.match(stdout, /posts: 1 ok, 0 failed, 0 not checked; newly gone: none/);
  assert.match(stdout, /inbox: 0 new/);
});

test('import counts labels on the wall and says how many are hidden', () => {
  const root = site([{ ...entry, hidden: 'by hand' }]);
  const file = path.join(root, 'demos.json');
  writeFileSync(file, JSON.stringify([{ ...entry, result_type: 'video' }]));
  assert.match(run('import.mjs', root, file).stdout, /1 entries, 1 hidden; on the wall: tested 0, shared 0, claimed 0, tools 0, mystery 0/);
});
