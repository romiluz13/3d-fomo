import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { isComboFolder } from './label.mjs';

export const RESULTS = ['video', 'website', 'game', 'product', 'image', 'other'];

const KINDS = ['engine', 'library', 'model', 'service', 'connector', 'skill'];
const FREE = ['yes', 'limits', 'no', 'unknown'];

const isUrl = (v) => typeof v === 'string' && /^https?:\/\/[^\s<>"]+$/.test(v);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.startsWith(v) === true;
const hasHtml = (v) => typeof v === 'string' && /<[a-z!\/?]/i.test(v);
const isDir = (p) => {
  try { return statSync(p).isDirectory(); } catch { return false; }
};
const isReason = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 120 && !/[\r\n]/.test(v) && !hasHtml(v);
export const words = (v) => v.trim().split(/\s+/).length;
export const postKey = (url) => url.match(/\/status\/(\d+)/)?.[1] ?? url.replace(/\/+$/, '');

const badWords = (t) => [
  !isReason(t.said) && 'said must be one plain line of up to 120 characters',
  !(typeof t.quote === 'string' && t.quote.trim() && words(t.quote) < 25) && 'quote must be 1 to 24 words',
  !isUrl(t.link) && 'link is not an http link',
];

export function validate(entries, tools, { root }) {
  const problems = [];
  const known = new Set(tools.map((t) => t.id));
  const seen = new Set();
  const ids = new Set();

  for (const e of entries) {
    const say = (what) => problems.push(`${e.id}: ${what}`);
    if (ids.has(e.id)) say('duplicate id');
    ids.add(e.id);
    if ('label' in e) say('stored label (labels are derived, never stored)');
    if (!isUrl(e.url)) say('missing link: url');
    else if (seen.has(postKey(e.url))) say(`duplicate url ${e.url}`);
    else seen.add(postKey(e.url));
    if (!Array.isArray(e.tools)) say('tools must be a list');
    else for (const id of e.tools) if (!known.has(id)) say(`unknown tool "${id}"`);
    if (e.also && !(Array.isArray(e.also) && e.also.every((v) => typeof v === 'string' && v.trim() && v.length <= 80 && !hasHtml(v)))) say('also must be a list of short plain names');
    if ((e.tools?.length || e.also?.length) && !isUrl(e.tools_link)) say('missing link: tools link');
    if (e.demo != null && !isUrl(e.demo)) say('demo is not an http link');
    if (e.recipe) {
      if (!isUrl(e.recipe.link)) say('missing link: recipe link');
      if (!e.recipe.quote?.trim()) say('recipe without a quote');
      else if (words(e.recipe.quote) >= 25) say('quote is 25 words or more');
      if (hasHtml(e.recipe.quote)) say('HTML in quote');
    }
    for (const field of ['title', 'author']) if (hasHtml(e[field])) say(`HTML in ${field}`);
    if (!e.title?.trim() || e.title.length >= 80) say('title must be 1 to 79 characters');
    if (!RESULTS.includes(e.result)) say(`unknown result "${e.result}"`);
    if (!isDate(e.date)) say(`bad date "${e.date}"`);
    if (!e.link) say('missing link status');
    if ('hidden' in e && !isReason(e.hidden)) say('hidden must be a short plain reason (one line, up to 120 characters)');
    if (e.tested) {
      const { folder, date, machine } = e.tested;
      if (!isComboFolder(folder) || !isDir(path.join(root, folder))) say(`tested without a folder under combos/ (${folder})`);
      else if (!isDate(date) || !machine?.trim()) say('tested without a date and machine');
    }
  }
  for (const t of tools) {
    const say = (what) => problems.push(`${t.id}: ${what}`);
    if ([t.name, t.cost, t.install, t.needs].some(hasHtml)) say('HTML in tool text');
    for (const field of ['url', 'source']) if (t[field] != null && !isUrl(t[field])) say(`${field} is not an http link`);
    if (!KINDS.includes(t.kind)) say(`unknown kind "${t.kind}"`);
    if (!FREE.includes(t.free)) say(`unknown free value "${t.free}"`);
    if (t.free_use) for (const what of badWords(t.free_use).filter(Boolean)) say(`free_use ${what}`);
  }
  return problems;
}

export function validateMeasured(measured, entries) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return Object.entries(measured).flatMap(([id, m]) => [
    !byId.has(id) && 'is not on the wall',
    byId.has(id) && !byId.get(id).demo && 'has no live page',
    !isDate(m.date) && 'date is not a date',
    !(Number.isInteger(m.facts) && m.facts > 0) && 'facts must be a whole number above 0',
  ].filter(Boolean).map((what) => `measured.json: ${id} ${what}`));
}

export function validateRan(ran, entries, { root }) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return Object.entries(ran).flatMap(([id, r]) => {
    const picture = byId.has(id) && `site/ran/${postKey(byId.get(id).url)}.webp`;
    return [
      !picture && 'is not on the wall',
      picture && !existsSync(path.join(root, picture)) && `has no picture at ${picture}`,
      !isDate(r.date) && 'date is not a date',
      !isReason(r.machine) && 'machine must be one plain line',
      !isReason(r.credit) && 'credit must be one plain line of up to 120 characters',
      !(isUrl(r.code) && /\/[0-9a-f]{40}(\/|$)/.test(r.code)) && 'code must be a link with the full commit in it',
    ].filter(Boolean).map((what) => `ran.json: ${id} ${what}`);
  });
}

export function validateSaid(file, facts, entries) {
  const ids = new Set(entries.map((e) => e.id));
  return Object.entries(facts).flatMap(([id, t]) => [
    !ids.has(id) && 'is not on the wall',
    ...badWords(t),
  ].filter(Boolean).map((what) => `${file}.json: ${id} ${what}`));
}

export const validateNews = (news) => [...validateFreeParts(news, 'new.json'), ...news.filter((n) => !isDate(n.date)).map((n) => `new.json: ${n.name} date is not a date`)];

export function validateFreeParts(parts, file = 'free-parts.json') {
  return parts.flatMap((p) => [
    !isReason(p.name) && 'name must be one plain line',
    !isReason(p.job) && 'job must be one plain line',
    ...badWords(p),
  ].filter(Boolean).map((what) => `${file}: ${p.name} ${what}`));
}

export function validateEasy(easy, checks) {
  return Object.entries(easy).flatMap(([id, s]) => [
    !checks[id] && 'has no recipe we opened',
    !isReason(s.how) && 'how must be one plain line of up to 120 characters',
    !isUrl(s.link) && 'link is not an http link',
  ].filter(Boolean).map((what) => `easy.json: ${id} ${what}`));
}

export function validateByCode(byCode, entries) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  return Object.entries(byCode).flatMap(([id, c]) => [
    !byId.has(id) && 'is not on the wall',
    byId.has(id) && byId.get(id).result !== 'video' && 'is not a video',
    !(typeof c.quote === 'string' && c.quote.trim() && words(c.quote) < 25) && 'quote must be 1 to 24 words',
    !isUrl(c.link) && 'link is not an http link',
  ].filter(Boolean).map((what) => `by-code.json: ${id} ${what}`));
}

export function validateChecks(checks, entries) {
  const ids = new Set(entries.map((e) => e.id));
  return Object.entries(checks).flatMap(([id, c]) => [
    !ids.has(id) && 'is not on the wall',
    !isUrl(c.link) && 'link is not an http link',
    !isDate(c.opened) && 'opened is not a date',
    !isReason(c.note) && 'note must be one plain line of up to 120 characters',
  ].filter(Boolean).map((what) => `recipe-checks.json: ${id} ${what}`));
}
