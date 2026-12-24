import { readFileSync } from 'node:fs';
import { alsoUsed, toolIds } from './aliases.mjs';
import { readData, writeData } from './files.mjs';
import { labelOf } from './label.mjs';
import { postKey, words } from './validate.mjs';

const RESULT = { video: 'video', game: 'game', '3d_website': 'website', website: 'website', product_shot: 'product', product: 'product', image: 'image' };
const DEMO = /(?:Live demo|Live|Play):\s*(https?:\/\/\S+?)(?=[.,;]?(?:\s|$))/;

function recipeOf(recipe) {
  const { shared, quote, link } = recipe ?? {};
  if (!shared || !quote?.trim() || !link) return null;
  const all = quote.trim().split(/\s+/);
  return { quote: words(quote) < 25 ? quote.trim() : `${all.slice(0, 24).join(' ')}…`, link };
}

export function convert(rows, { tools, previous = [], rejected = {} }) {
  const known = new Set(tools.map((t) => t.id));
  const old = new Map(previous.map((e) => [postKey(e.url), e]));
  const entries = new Map();
  const unmapped = {};

  for (const row of rows) {
    const key = postKey(row.url);
    if (entries.has(key)) continue;
    const author = row.author.replace(/^@/, '');
    const before = old.get(key);
    const id = `${author}-${key}`;
    const used = new Set();
    const also = new Set();
    for (const name of row.tools ?? []) {
      const ids = toolIds(name);
      const priced = ids?.every((i) => known.has(i));
      if (priced) ids.forEach((i) => used.add(i));
      else (unmapped[name] ??= []).push(id);
      const said = alsoUsed(name) ?? (ids && !priced ? name.trim() : null);
      if (said) also.add(said);
    }
    const disputed = row.disputed || /\bdisputed\b/i.test(row.notes ?? '');
    const hidden = before?.hidden ?? (disputed ? 'held back until we know who made it' : null);
    entries.set(key, {
      id,
      url: row.url.replace(/\/+$/, ''),
      author,
      date: row.date,
      title: row.title,
      result: RESULT[row.result_type] ?? 'other',
      tools: [...used],
      ...(also.size && { also: [...also] }),
      tools_link: row.tools_link || row.url,
      recipe: rejected[id] ? null : recipeOf(row.recipe),
      demo: row.demo ?? row.notes?.match(DEMO)?.[1] ?? null,
      likes: row.likes ?? null,
      seen_at: row.seen_at,
      link: before?.link ?? { ok: null, checked: null, fails: 0 },
      gone: before?.gone ?? false,
      tested: before?.tested ?? null,
      ...(hidden && { hidden }),
    });
  }

  const dropped = [];
  for (const [key, entry] of old) {
    if (entries.has(key)) continue;
    if (entry.tested) entries.set(key, entry);
    else dropped.push(entry.id);
  }
  return { entries: [...entries.values()], unmapped, dropped };
}

export function importFile(file, root) {
  const rows = JSON.parse(readFileSync(file, 'utf8'));
  const result = convert(rows, {
    tools: readData(root, 'tools'),
    previous: readData(root, 'entries', []),
    rejected: readData(root, 'recipe-rejects', {}),
  });
  writeData(root, 'entries', result.entries);
  const counts = { tested: 0, shared: 0, claimed: 0, tools: 0, mystery: 0 };
  for (const entry of result.entries) if (!entry.hidden) counts[labelOf(entry)] += 1;
  const hidden = result.entries.filter((entry) => entry.hidden).length;
  return { ...result, counts, hidden };
}
