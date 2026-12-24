import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readData } from '../lib/files.mjs';
import { alsoUsed, toolIds } from '../lib/aliases.mjs';

const tools = readData(path.join(import.meta.dirname, '..'), 'tools');

test('the tool ids our combos use exist, with a home page and a source', () => {
  for (const id of ['blender', 'three', 'gsap', 'react-three-fiber', 'drei', 'ffmpeg', 'puppeteer', 'hyperframes']) {
    const tool = tools.find((t) => t.id === id);
    assert.ok(tool?.url && tool.source && tool.checked, id);
  }
  assert.equal(new Set(tools.map((t) => t.id)).size, tools.length);
});

test('Cycles is part of Blender and three.js has one id', () => {
  assert.deepEqual(toolIds('Cycles'), ['blender']);
  assert.deepEqual(toolIds('Three.js'), ['three']);
  assert.deepEqual(toolIds('Blender Python'), ['blender']);
  assert.deepEqual(toolIds('Codex (GPT-6.3)'), ['codex']);
  assert.deepEqual(toolIds('After Effects'), ['adobe-cc']);
  assert.deepEqual(toolIds('Roblox'), ['roblox-studio']);
  assert.deepEqual(toolIds('Cinetic'), ['cinetic']);
  assert.deepEqual(toolIds('Kimi K3.1 Pro'), ['kimi']);
  assert.deepEqual(toolIds('Hunyuan3D 3.6'), ['hunyuan3d']);
  assert.deepEqual(toolIds('Hunyuan 3D 3.6'), ['hunyuan3d']);
  assert.deepEqual(toolIds('Rattle'), ['rattle']);
  assert.deepEqual(toolIds('Hyper3D Rodin Gen-2.5'), ['rodin']);
  assert.equal(alsoUsed('water shaders'), null);
  assert.deepEqual(toolIds('FFmpeg'), ['ffmpeg']);
  assert.deepEqual(toolIds('Puppeteer'), ['puppeteer']);
});

test('version and role suffixes do not make a new tool', () => {
  assert.deepEqual(toolIds('GPT-6.3 Astra persistent'), ['gpt-astra']);
  assert.deepEqual(toolIds('three.js WebGPU'), ['three', 'webgpu']);
  assert.deepEqual(toolIds('Godot 4.8'), ['godot']);
  assert.deepEqual(toolIds('ElevenLabs SFX v3'), ['elevenlabs']);
  assert.deepEqual(toolIds('Claude Fable 5.2 (orchestrator)'), ['claude-fable']);
});

test('the names people use for the newer tools lead to one record each', () => {
  const names = {
    'A1 mini': 'a1-mini', virtucamera2: 'virtucamera', charbaby: 'charbaby', 'Claude 3D Builds': 'claude-3d-builds', '@threejs': 'three', 'GSL 2.0': 'gaussian-splat-lite', 'Gaussian Splat Lite 2.0': 'gaussian-splat-lite',
    'Genie 4': 'genie', 'Godot con MCP': 'godot', UE: 'unreal', Houdini: 'houdini', EmberGen: 'embergen', 'meshy ai': 'meshy', 'Meshy Agent': 'meshy', 'minimax m4': 'minimax-m4', PlayCanvas: 'playcanvas', Figma: 'figma', Rive: 'rive', 'Next.js': 'nextjs',
    SolidCraft: 'solidcraft', 'world labs atlas': 'world-labs', 'text-to-cad': 'text-to-cad', React: 'react', 'Motion Canvas': 'motion-canvas', Python: 'python', 'Python (28 scripts)': 'python', Unity: 'unity',
    'Gemini Omni': 'gemini-omni', Whisper: 'whisper', DeepSeek: 'deepseek', 'make-the-film': 'make-the-film', 'voxel-classic': 'voxel-classic', 'Roblox Studio': 'roblox-studio', Flask: 'flask-do',
  };
  for (const [name, id] of Object.entries(names)) {
    assert.deepEqual(toolIds(name), [id], name);
    assert.ok(tools.some((t) => t.id === id), `no record for ${id}`);
  }
  assert.equal(alsoUsed('4DGS'), null);
  assert.equal(alsoUsed('mcp'), 'an unnamed MCP server');
});
