import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { asPage, askFor, GUIDE, LIVE, references } from '../lib/guide.mjs';
import { agentsPage } from '../site/agents.mjs';
import { loadWall } from '../lib/load.mjs';
import { readData } from '../lib/files.mjs';

const root = path.resolve(import.meta.dirname, '..');
const skill = readFileSync(path.join(root, GUIDE, 'SKILL.md'), 'utf8');
const onDisk = Object.fromEntries(readdirSync(path.join(root, GUIDE, 'references')).map((f) => [f, readFileSync(path.join(root, GUIDE, 'references', f), 'utf8')]));
const wall = loadWall(root);
const made = references({ wall, tools: readData(root, 'tools'), freeParts: readData(root, 'free-parts', []) });

test('the guide’s lists are in step with the data of the wall', () => {
  for (const [name, text] of Object.entries(made)) assert.ok(onDisk[name] === text, `${name} is old. Run: npm run guide`);
});

test('every recipe we opened is in the guide once, and says when a person has to paste it', () => {
  const lists = Object.entries(made).filter(([f]) => f.startsWith('recipes-')).map(([, t]) => t).join('\n');
  for (const e of wall.filter((x) => x.recipe?.opened)) {
    const lines = lists.split('\n').filter((l) => l.includes(`](${e.url})`));
    assert.equal(lines.length, 1, e.id);
    assert.ok(lines[0].includes(e.recipe.link), e.id);
    assert.equal(/ask the person to paste it/.test(lines[0]), /^https:\/\/(x|twitter)\.com\//.test(e.recipe.link), e.id);
  }
});

test('every tool with a price is in the guide, with the day we read it and where', () => {
  const lists = Object.entries(made).filter(([f]) => f.startsWith('tools-')).map(([, t]) => t).join('\n');
  for (const t of readData(root, 'tools')) {
    const line = lists.split('\n').find((l) => l.startsWith(`- **${t.name}**`));
    assert.ok(line?.includes(t.cost), t.id);
    assert.equal(line.match(/\[source\]\((.*)\)/)?.[1], t.source ?? undefined, t.id);
  }
  assert.match(lists, /Read on 2026-/);
});

test('an agent gets each file whole: short enough for one command’s output', () => {
  for (const [name, text] of [['SKILL.md', skill], ...Object.entries(onDisk)]) assert.ok(text.length < 25_000, `${name} has ${text.length} characters`);
  assert.ok(skill.split('\n').length <= 150, `${skill.split('\n').length} lines`);
});

test('the skill can be found: its name is its folder and says 3D, and its description fits', () => {
  const [, head] = skill.split('---\n');
  assert.equal(head.match(/^name: (.*)$/m)[1], path.basename(GUIDE));
  assert.match(path.basename(GUIDE), /3d/);
  assert.ok(head.match(/^description: (.*)$/m)[1].length <= 1024);
});

test('every file the guide names is there, and no file is left unnamed', () => {
  const named = new Set([...skill.matchAll(/references\/([\w-]+\.md)/g)].map((m) => m[1]));
  for (const f of named) assert.ok(existsSync(path.join(root, GUIDE, 'references', f)), f);
  assert.deepEqual([...named].sort(), Object.keys(onDisk).sort());
});

test('the page at /llms.txt is the same guide, with full addresses and without the skill’s header', () => {
  const text = asPage(skill, 'https://shop.example.test/');
  assert.match(text, /^# Build in 3D\n\n> /);
  assert.doesNotMatch(text, /^---$|(?<!\/)references\//m);
  for (const f of Object.keys(onDisk)) assert.ok(text.includes(`https://shop.example.test/guide/${f}`), f);
  const words = (s) => s.replace(/^---\n[\s\S]*?\n---\n/, '').replace(/https:\/\/shop\.example\.test\/guide\//g, 'references/').replace(/^> .*\n\n/m, '').trim();
  assert.equal(words(text), words(skill));
});

test('for a live page with no recipe, the guide and llms.txt offer to measure it, and ask first', () => {
  for (const [where, text] of Object.entries({ 'SKILL.md': skill, 'llms.txt': asPage(skill, LIVE) })) {
    const line = text.split('\n').find((l) => l.includes('`npx unshade look ADDRESS`'));
    assert.ok(line, where);
    assert.match(line, /shared no recipe[^.]*live page that draws with WebGL or WebGPU/, where);
    assert.match(line, /in single quotes, with any `'` in it written as `%27`/, where);
    assert.match(line, /[Aa]sk before the download/, where);
    assert.match(line, /measurements, not the author’s recipe/, where);
  }
});

test('the README gives the same line as the site', () => {
  assert.ok(readFileSync(path.join(root, 'README.md'), 'utf8').includes(askFor(LIVE)));
});

test('the page for agents shows today’s guide without a mark left over', () => {
  const html = agentsPage({ tested: readData(root, 'with-without'), skill, files: [], home: LIVE, repo: 'https://github.com/ann/shop' }).split('id="guide">')[1].split('</article>')[0];
  const text = html.replace(/<[^>]*>/g, '');
  assert.doesNotMatch(text, /\*\*|`|^#|\|--|\]\(|^- /m);
  assert.equal(html.match(/<h3>/g).length, skill.match(/^## /gm).length + 1);
  assert.equal(html.match(/<li>/g).length, skill.match(/^(- |\d+\. )/gm).length);
});
