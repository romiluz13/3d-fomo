import { readData, writeData } from './files.mjs';
import { get, oembedUrl } from './http.mjs';

const limited = (response) => response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0';

function source(name, { fetch, report }) {
  let down = null;
  const stop = (reason) => {
    if (!down) report.failed.push(`${name}: ${reason}`);
    down = reason;
  };
  return async (url, { gone = [] } = {}) => {
    if (down) return null;
    let response;
    try {
      response = await get(fetch, url);
      if (response.ok) return { ok: true, body: await response.json() };
    } catch (error) {
      stop(error.message);
      return null;
    }
    if (gone.includes(response.status) && !limited(response)) return { ok: false };
    stop(limited(response) ? `rate limited (${response.status})` : `answered ${response.status}`);
    return null;
  };
}

async function checkPosts(entries, { x, today, report }) {
  const answered = [];
  await pool(6, entries, async (entry) => {
    const answer = await x(oembedUrl(entry.url), { gone: [403, 404] });
    if (answer) answered.push({ entry, ok: answer.ok });
  });
  const failed = answered.filter((a) => !a.ok).length;
  report.posts = { ok: answered.length - failed, failed, skipped: entries.length - answered.length };
  // X answers 403/404 to everyone during some outages; believing it twice would mark the whole wall gone.
  if (failed * 3 > answered.length) {
    report.failed.push(`X oEmbed: ${failed} of ${answered.length} posts failed, treated as an outage`);
    return;
  }
  for (const { entry, ok } of answered) {
    const fails = ok ? 0 : entry.link.fails + 1;
    entry.link = { ok, checked: today, fails };
    if (fails >= 2 && !entry.gone) report.gone.push(entry.id);
    entry.gone = fails >= 2;
  }
}

function pool(size, items, work) {
  const queue = [...items];
  return Promise.all(Array.from({ length: size }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

async function lookUp(source, name, url, { report }, label) {
  const answer = await source(url, { gone: [404] });
  if (answer && !answer.ok) report.failed.push(`${label}: ${name} answered 404`);
  return answer?.ok ? answer.body : null;
}

async function checkTool(tool, context) {
  const { npm, github, today } = context;
  if (!tool.npm && !tool.repo) return;
  const release = tool.npm && (await lookUp(npm, tool.npm, `https://registry.npmjs.org/${tool.npm}/latest`, context, 'npm'));
  const repo = tool.repo && (await lookUp(github, tool.repo, `https://api.github.com/repos/${tool.repo}`, context, 'GitHub'));
  if (release) tool.version = release.version;
  if (repo) tool.stars = repo.stargazers_count;
  if ((!tool.npm || release) && (!tool.repo || repo)) tool.checked = today;
}

const QUERIES = ['three.js', 'Blender MCP', 'Remotion', 'WebGPU', 'AI generated video'];

async function findStories({ hn, now, today, report }, entries, inbox) {
  const since = Math.floor(now.getTime() / 1000) - 14 * 86400;
  const known = new Set([...inbox.map((c) => c.url), ...entries.flatMap((e) => [e.url, e.demo])]);
  for (const query of QUERIES) {
    const search = new URLSearchParams({ query, restrictSearchableAttributes: 'title', typoTolerance: 'false', tags: 'story', numericFilters: `created_at_i>${since},points>10`, hitsPerPage: '20' });
    const answer = await hn(`https://hn.algolia.com/api/v1/search_by_date?${search}`);
    if (!answer) return;
    for (const hit of answer.body.hits) {
      const url = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      if (known.has(url)) continue;
      known.add(url);
      inbox.push({ url, title: hit.title, source: 'hn', found: today });
      report.added += 1;
    }
  }
}

export async function refresh({ root, fetch = globalThis.fetch, now = new Date() }) {
  const entries = readData(root, 'entries');
  const tools = readData(root, 'tools');
  const inbox = readData(root, 'inbox', []);
  const report = { failed: [], gone: [], added: 0, posts: { ok: 0, failed: 0, skipped: 0 } };
  const x = source('X oEmbed', { fetch, report });
  const npm = source('npm', { fetch, report });
  const github = source('GitHub', { fetch, report });
  const hn = source('Hacker News', { fetch, report });
  const context = { x, npm, github, hn, now, today: now.toISOString().slice(0, 10), report };
  await checkPosts(entries, context);
  await pool(2, tools, (tool) => checkTool(tool, context));
  await findStories(context, entries, inbox);
  writeData(root, 'inbox', inbox);
  writeData(root, 'entries', entries);
  writeData(root, 'tools', tools);
  return report;
}
