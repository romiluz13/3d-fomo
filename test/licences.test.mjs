import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packagesIn } from '../scripts/licences.mjs';

test('the packages of a bundle are those with bytes in it, scoped names included', () => {
  const meta = { outputs: { 'app.js': { inputs: { 'node_modules/react/index.js': { bytesInOutput: 10 }, 'node_modules/a/node_modules/@b/c/x.js': { bytesInOutput: 1 }, 'node_modules/unused/x.js': { bytesInOutput: 0 }, 'src/main.js': { bytesInOutput: 5 } } } } };
  assert.deepEqual(packagesIn(meta), ['node_modules/a/node_modules/@b/c', 'node_modules/react']);
});

for (const [box, names] of [['box-r3f-drei', ['react', 'react-dom', '@react-three/fiber', '@react-three/drei', 'three', 'zustand']], ['box-blender-three-gsap', ['three', 'gsap']]])
  test(`${box} carries the licences of what it is built from`, () => {
    const text = readFileSync(new URL(`../combos/${box}/dist/licenses.txt`, import.meta.url), 'utf8');
    for (const n of names) assert.match(text, new RegExp(`^${n} \\d`, 'm'), n);
    assert.match(text, /Copyright/);
  });
