import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { refresh } from '../lib/refresh.mjs';

const fixture = (name) => readFileSync(path.join(import.meta.dirname, 'fixtures', name), 'utf8');
const day1 = new Date('2026-12-24T12:00:00Z');
const day2 = new Date('2026-12-25T12:00:00Z');
const entry = (n, change = {}) => ({
  id: `ann-${n}`, url: `https://x.com/ann/status/${n}`, title: 'A scene', recipe: null, demo: null,
  link: { ok: null, checked: null, fails: 0 }, gone: false, tested: null, ...change,
});
const site = (entries, tools = [], inbox) => {
  const root = mkdtempSync(path.join(tmpdir(), 'fomo-'));
  mkdirSync(path.join(root, 'data'));
  writeFileSync(path.join(root, 'data/entries.json'), JSON.stringify(entries));
  writeFileSync(path.join(root, 'data/tools.json'), JSON.stringify(tools));
  if (inbox) writeFileSync(path.join(root, 'data/inbox.json'), JSON.stringify(inbox));
  return root;
};
const read = (root, name) => JSON.parse(readFileSync(path.join(root, `data/${name}.json`), 'utf8'));
const answers = (over = {}) => async (url) => {
  const { host, href } = new URL(url);
  for (const [part, answer] of Object.entries(over)) if (href.includes(part)) return answer();
  if (host === 'publish.twitter.com') return new Response(fixture('oembed.json'));
  if (host === 'registry.npmjs.org') return new Response(fixture('npm-three.json'));
  if (host === 'api.github.com') return new Response(fixture('github-three.json'));
  if (host === 'hn.algolia.com') return new Response(fixture('hn.json'));
  throw new Error(`unexpected request ${href}`);
};
const status = (code, headers) => () => new Response('{}', { status: code, headers });

test('a live post is marked ok', async () => {
  const root = site([entry(1)]);
  const report = await refresh({ root, fetch: answers(), now: day1 });
  assert.deepEqual(read(root, 'entries')[0].link, { ok: true, checked: '2026-12-24', fails: 0 });
  assert.deepEqual(report.failed, []);
});

test('a post is gone only after failing on two separate runs, and comes back if it returns', async () => {
  const root = site([1, 2, 3].map((n) => entry(n)));
  const missing = answers({ 'status%2F1&': status(404) });
  const first = await refresh({ root, fetch: missing, now: day1 });
  assert.deepEqual(read(root, 'entries')[0].link, { ok: false, checked: '2026-12-24', fails: 1 });
  assert.equal(read(root, 'entries')[0].gone, false);
  assert.deepEqual(first.failed, []);
  const second = await refresh({ root, fetch: missing, now: day2 });
  assert.equal(read(root, 'entries')[0].gone, true);
  assert.deepEqual(second.gone, ['ann-1']);
  await refresh({ root, fetch: answers(), now: day2 });
  assert.equal(read(root, 'entries')[0].gone, false);
});

test('a rate limit or an outage is a failed source: old data stays and the source is named', async () => {
  const before = entry(1, { link: { ok: true, checked: '2026-12-01', fails: 1 } });
  for (const answer of [status(429), status(503), () => { throw new Error('socket hang up'); }]) {
    const root = site([before]);
    const report = await refresh({ root, fetch: answers({ 'publish.twitter.com': answer }), now: day1 });
    assert.deepEqual(read(root, 'entries'), [before]);
    assert.equal(report.failed.length, 1);
    assert.match(report.failed[0], /^X oEmbed: /);
  }
});

const tool = (change = {}) => ({ id: 'three-js', npm: 'three', repo: 'mrdoob/three.js', version: '0.1.0', stars: 5, checked: '2026-12-01', cost: 'Free.', ...change });

test('versions come from npm and stars from GitHub', async () => {
  const root = site([], [tool(), tool({ id: 'claude', npm: null, repo: null })]);
  await refresh({ root, fetch: answers(), now: day1 });
  const [three, claude] = read(root, 'tools');
  assert.deepEqual(three, tool({ version: '0.188.0', stars: 122499, checked: '2026-12-24' }));
  assert.deepEqual(claude, tool({ id: 'claude', npm: null, repo: null }));
});

test('a GitHub rate limit keeps old stars, stops asking, and names GitHub', async () => {
  let asked = 0;
  const limit = () => (asked++, status(403, { 'x-ratelimit-remaining': '0' })());
  const root = site([], Array.from({ length: 10 }, (_, i) => tool({ id: `t${i}` })));
  const report = await refresh({ root, fetch: answers({ 'api.github.com': limit }), now: day1 });
  const [first] = read(root, 'tools');
  assert.deepEqual([first.stars, first.version, first.checked], [5, '0.188.0', '2026-12-01']);
  assert.deepEqual(report.failed, ['GitHub: rate limited (403)']);
  assert.ok(asked <= 6, `asked ${asked} times`);
});

test('no more than six requests run at once', async () => {
  let running = 0;
  let peak = 0;
  const answer = answers();
  const fetch = async (url, options) => {
    peak = Math.max(peak, ++running);
    await new Promise((done) => setTimeout(done, 2));
    running -= 1;
    return answer(url, options);
  };
  await refresh({ root: site(Array.from({ length: 30 }, (_, i) => entry(i + 1))), fetch, now: day1 });
  assert.equal(peak, 6);
});

test('one renamed repository is reported and the other tools still update', async () => {
  const root = site([], [tool({ id: 'old', npm: null, repo: 'gone/repo' }), tool()]);
  const report = await refresh({ root, fetch: answers({ 'gone/repo': status(404) }), now: day1 });
  const [old, three] = read(root, 'tools');
  assert.deepEqual([old.stars, old.checked], [5, '2026-12-01']);
  assert.equal(three.stars, 122499);
  assert.deepEqual(report.failed, ['GitHub: gone/repo answered 404']);
});

test('new Hacker News stories from the last 14 days go to the inbox once', async () => {
  const [first, second, third] = JSON.parse(fixture('hn.json')).hits;
  const asked = [];
  const answer = answers();
  const fetch = (url, options) => (asked.push(new URL(url)), answer(url, options));
  const known = { url: second.url, title: 'seen', source: 'x', found: '2026-12-01' };
  const root = site([entry(1, { demo: third.url })], [], [known]);
  const report = await refresh({ root, fetch, now: day1 });
  assert.deepEqual(read(root, 'inbox'), [known, { url: first.url, title: first.title, source: 'hn', found: '2026-12-24' }]);
  assert.equal(report.added, 1);
  const search = asked.find((u) => u.host === 'hn.algolia.com');
  assert.equal(search.searchParams.get('restrictSearchableAttributes'), 'title');
  assert.equal(search.searchParams.get('typoTolerance'), 'false');
  assert.match(search.searchParams.get('numericFilters'), new RegExp(`created_at_i>${Date.parse('2026-12-10T12:00:00Z') / 1000}\\b`));
  await refresh({ root, fetch, now: day2 });
  assert.equal(read(root, 'inbox').length, 2);
});

test('Hacker News down keeps the inbox and names it', async () => {
  const root = site([], [], [{ url: 'https://example.com', title: 't', source: 'x', found: '2026-12-01' }]);
  const report = await refresh({ root, fetch: answers({ 'hn.algolia.com': status(500) }), now: day1 });
  assert.equal(read(root, 'inbox').length, 1);
  assert.deepEqual(report.failed, ['Hacker News: answered 500']);
});

test('refresh touches only link, gone, version, stars and checked', async () => {
  const before = { ...entry(1), tested: { folder: 'combos/x' }, extra: 'kept' };
  const root = site([before], [tool()]);
  await refresh({ root, fetch: answers(), now: day1 });
  assert.deepEqual({ ...read(root, 'entries')[0], link: before.link }, before);
  assert.deepEqual({ ...read(root, 'tools')[0], version: '0.1.0', stars: 5, checked: '2026-12-01' }, tool());
});

test('more than a third of posts failing is an outage: old link data stays and X is named', async () => {
  const before = [1, 2, 3, 4, 5].map((n) => entry(n, { link: { ok: false, checked: '2026-12-01', fails: 1 } }));
  const root = site(before);
  const report = await refresh({ root, fetch: answers({ 'status%2F1&': status(404), 'status%2F2&': status(403) }), now: day1 });
  assert.deepEqual(read(root, 'entries'), before);
  assert.deepEqual(report.gone, []);
  assert.deepEqual(report.failed, ['X oEmbed: 2 of 5 posts failed, treated as an outage']);
});

test('a third of posts failing or less is taken at its word', async () => {
  const root = site([1, 2, 3].map((n) => entry(n)));
  const report = await refresh({ root, fetch: answers({ 'status%2F1&': status(404) }), now: day1 });
  assert.equal(read(root, 'entries')[0].link.fails, 1);
  assert.deepEqual(report.failed, []);
});
