import test from 'node:test';
import assert from 'node:assert/strict';
import { labelOf } from '../lib/label.mjs';

const base = { tools: [], tools_link: null, recipe: null, tested: null };
const recipe = { quote: 'the prompt', link: 'https://example.com/r' };
const opened = { ...recipe, opened: '2026-12-24', note: 'The repo has the scripts.' };
const tested = { folder: 'combos/scene', date: '2026-12-24', machine: 'M3 laptop' };

test('a label comes from the evidence: tested, shared, claimed, tools, mystery', () => {
  assert.equal(labelOf({ ...base, tools: ['blender'], tools_link: 'https://x.com/a', recipe, tested }), 'tested');
  assert.equal(labelOf({ ...base, tools: ['blender'], tools_link: 'https://x.com/a', recipe: opened }), 'shared');
  assert.equal(labelOf({ ...base, tools: ['blender'], tools_link: 'https://x.com/a', recipe }), 'claimed');
  assert.equal(labelOf({ ...base, tools: ['blender'], tools_link: 'https://x.com/a' }), 'tools');
  assert.equal(labelOf(base), 'mystery');
});

test('half a proof earns nothing', () => {
  assert.equal(labelOf({ ...base, tested: { ...tested, machine: '' } }), 'mystery');
  assert.equal(labelOf({ ...base, tested: { ...tested, folder: 'elsewhere/scene' } }), 'mystery');
  assert.equal(labelOf({ ...base, tested: { ...tested, folder: 'combos/../lib' } }), 'mystery');
  assert.equal(labelOf({ ...base, recipe: { quote: 'q', link: null } }), 'mystery');
  assert.equal(labelOf({ ...base, tools: ['blender'] }), 'mystery');
});

test('a recipe we opened counts without a quote, but only with the day and what we found', () => {
  const bare = { ...opened, quote: null };
  assert.equal(labelOf({ ...base, recipe: bare }), 'shared');
  assert.equal(labelOf({ ...base, recipe: { ...bare, note: '' } }), 'mystery');
  assert.equal(labelOf({ ...base, recipe: { ...bare, opened: null } }), 'mystery');
});

test('a stored label is ignored', () => {
  assert.equal(labelOf({ ...base, label: 'tested' }), 'mystery');
});

test('a tool we have no price for still counts as named', () => {
  assert.equal(labelOf({ ...base, also: ['Rust'], tools_link: 'https://x.com/a' }), 'tools');
});
