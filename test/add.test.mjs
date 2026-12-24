import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { addPost } from '../lib/add.mjs';

const oembed = readFileSync(path.join(import.meta.dirname, 'fixtures/oembed.json'), 'utf8');
const url = 'https://x.com/sharifshameem/status/2131470229683548483';
const now = new Date('2026-12-24T12:00:00Z');
const site = (entries = []) => {
  const root = mkdtempSync(path.join(tmpdir(), 'fomo-'));
  mkdirSync(path.join(root, 'data'));
  writeFileSync(path.join(root, 'data/entries.json'), JSON.stringify(entries));
  return root;
};
const inbox = (root) => JSON.parse(readFileSync(path.join(root, 'data/inbox.json'), 'utf8'));
const calls = [];
const fetch = async (to, options) => {
  calls.push({ to: String(to), options });
  return new Response(oembed, { status: 200 });
};

test('a post becomes a candidate with author, date and text, and no label', async () => {
  const root = site();
  const { added } = await addPost(`${url}?s=20`, { root, fetch, now });
  assert.equal(added, true);
  const [candidate] = inbox(root);
  assert.equal(candidate.url, url);
  assert.equal(candidate.author, 'sharifshameem');
  assert.equal(candidate.date, '2026-12-11');
  assert.match(candidate.text, /^6\.3 Astra recreated the original Sutro Baths in Blender\.\n\nThe bathhouse .* there's almost no footage/s);
  assert.doesNotMatch(candidate.text, /<|&#39;/);
  assert.ok(candidate.title.length < 80);
  assert.equal(candidate.source, 'x');
  assert.equal(candidate.found, '2026-12-24');
  assert.ok(!('label' in candidate));
});

test('it asks X oEmbed with a generic user agent and a timeout', () => {
  const { to, options } = calls.at(-1);
  assert.equal(to, `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}&omit_script=1`);
  assert.equal(options.headers['user-agent'], '3d-fomo-refresh');
  assert.ok(options.signal instanceof AbortSignal);
});

test('a post already known is not added twice', async () => {
  const root = site();
  await addPost(url, { root, fetch, now });
  assert.equal((await addPost(url, { root, fetch, now })).added, false);
  assert.equal(inbox(root).length, 1);
  const onWall = site([{ url }]);
  assert.equal((await addPost(url, { root: onWall, fetch, now })).added, false);
});

test('only post links are accepted', async () => {
  await assert.rejects(addPost('https://example.com/a', { root: site(), fetch, now }), /not an X post link/);
});

test('a failed lookup says so and writes nothing', async () => {
  const root = site();
  await assert.rejects(addPost(url, { root, fetch: async () => new Response('<html>', { status: 404 }), now }), /404/);
  assert.throws(() => inbox(root), /ENOENT/);
});
