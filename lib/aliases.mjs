const RULES = [
  [/^(openai |gpt[- ])?(\d\.\d[- ])?astra([- ]\d\.\d)?( high| ultra| \(max\)| persistent| \(persistent[^)]*\))?$/i, ['gpt-astra']],
  [/^gpt-\d\.\d sol$/i, ['gpt-sol']],
  [/^gpt image [\d.]+$/i, ['gpt-image']],
  [/^(claude )?opus( \d\.\d|[ -]next)?( \(stated for this one\)| \(5\.6\/6\)| xhigh)?$/i, ['claude-opus']],
  [/^(routed )?(claude )?sonnet( [\d./]+)?( checkpoint)?( \(as claimed\))?$/i, ['claude-sonnet']],
  [/^(claude )?fable \d\.\d( \(orchestrator\))?$/i, ['claude-fable']],
  [/^claude( \d\.\d)?$/i, ['claude']],
  [/^claude code$/i, ['claude-code']],
  [/^(openai )?codex( image generation| \(gpt-[\d.]+\))?$/i, ['codex']],
  [/^(gemini( \d)? )?neon$/i, ['gemini-neon']],
  [/^qwen 4 35b a3b$/i, ['qwen']],
  [/^(mcp-for-blender|mcp for blender)$/i, ['mcp-for-blender', 'blender']],
  [/^blender (mcp|\(mcp\)|\+ mcp)$/i, ['blender']],
  [/^blender( [\d.]+)?( cycles| python)?$/i, ['blender']],
  [/^cycles$/i, ['blender']],
  [/^(ue|unreal( engine)?)( [\d.]+)?$/i, ['unreal']],
  [/^@?three\.?js$/i, ['three']],
  [/^three\.?js webgpu$/i, ['three', 'webgpu']],
  [/^godot ([\d.]+|con mcp)$/i, ['godot']],
  [/^elevenlabs sfx v\d+$/i, ['elevenlabs']],
  [/^tsl( shaders)?$/i, ['three']],
  [/^webgpu( \(no three\.js\)| with html fallback)?$/i, ['webgpu']],
  [/^react three fiber( v\d+ alpha)?$/i, ['react-three-fiber']],
  [/^fal( mcp)?$/i, ['fal']],
  [/^higgsfield( mcp| gpu)?$/i, ['higgsfield']],
  [/^kling [\d.]+( preview)?$/i, ['kling']],
  [/^seedance( [\d.]+)?$/i, ['seedance']],
  [/^seedream( [\d.]+)?$/i, ['seedream']],
  [/^nano banana( \d| pro)?$/i, ['nano-banana']],
  [/^midjourney( v?[\d.]+)?$/i, ['midjourney']],
  [/^suno( v\d+)?$/i, ['suno']],
  [/^tripo(3d)?$/i, ['tripo']],
  [/^meshy( [\d.]+| ai| agent)?$/i, ['meshy']],
  [/^(gsl|gaussian splat lite)( [\d.]+)?$/i, ['gaussian-splat-lite']],
  [/^genie( \d)?$/i, ['genie']],
  [/^virtucamera ?2?$/i, ['virtucamera']],
  [/^world labs( (atlas|marble|martel))?$/i, ['world-labs']],
  [/^python( \(\d+ scripts\))?$/i, ['python']],
  [/^muse (video 2|2 video references)$/i, ['muse-video']],
  [/^minimax-h3 on colab$/i, ['minimax-h3']],
  [/^dreamina (canvas|marketing studio)$/i, ['dreamina']],
  [/^cinetic( v\d+)?$/i, ['cinetic']],
  [/^(hyper3d )?rodin( gen-[\d.]+)?$/i, ['rodin']],
  [/^hunyuan ?3d( [\d.]+)?$/i, ['hunyuan3d']],
  [/^trellis([. ]\d+)?$/i, ['trellis2']],
  [/^kimi k[\d.]+( flash| pro)?$/i, ['kimi']],
  [/^nano-banana-parallax skill$/i, ['nano-banana-parallax']],
  [/^walk-in-skill \(motionsites\)$/i, ['walk-in-skill']],
  [/^motion-studio skill$/i, ['motion-studio']],
  [/^three\.js water pro v\d+$/i, ['water-pro']],
];

const EXACT = {
  'after effects': 'adobe-cc', roblox: 'roblox-studio', rattle: 'rattle', bob: 'bob', 'mono-4dgs': 'mono-4dgs', 'vast.ai': 'vast-ai', spawnite: 'spawnite', spritecook: 'spritecook', rapier: 'rapier', mujoco: 'mujoco', gsplat: 'gsplat', 'supersplat fork': 'supersplat', octane: 'octane', 'gpt-ada': 'gpt-ada',
  'a1 mini': 'a1-mini', charbaby: 'charbaby', 'claude 3d builds': 'claude-3d-builds', houdini: 'houdini', embergen: 'embergen', 'minimax m4': 'minimax-m4', playcanvas: 'playcanvas', figma: 'figma', rive: 'rive',
  'next.js': 'nextjs', solidcraft: 'solidcraft', 'text-to-cad': 'text-to-cad', react: 'react', 'motion canvas': 'motion-canvas', unity: 'unity',
  'gemini omni': 'gemini-omni', whisper: 'whisper', deepseek: 'deepseek', 'make-the-film': 'make-the-film', 'voxel-classic': 'voxel-classic', 'roblox studio': 'roblox-studio', flask: 'flask-do',
  'adobe creative cloud': 'adobe-cc', antigravity: 'antigravity', chatgpt: 'chatgpt', colmap: 'colmap',
  'davinci resolve': 'davinci-resolve', 'drama 3': 'drama', elevenlabs: 'elevenlabs', 'fish audio': 'fish-audio',
  fishcreativehq: 'fishcreative', godot: 'godot', happywan: 'happywan', humanoit: 'humanoit', kvyverse: 'kvyverse',
  magnific: 'magnific', mixamo: 'mixamo', 'pi agent': 'pi-agent', remotion: 'remotion', remocn: 'remocn',
  strata: 'strata', veniceai: 'venice', gsap: 'gsap', drei: 'drei', 'react three drei': 'drei',
  hyperframes: 'hyperframes', 'manim': 'manim', 'spline': 'spline',
  nanolize: 'nanolize', ffmpeg: 'ffmpeg', puppeteer: 'puppeteer', esbuild: 'esbuild', 'cinema 4d': 'cinema-4d', redshift: 'redshift', 'nano-skill': 'nano-skill', 'runreal_dev tools': 'runreal-tools',
};

export function toolIds(name) {
  const clean = name.trim();
  const rule = RULES.find(([pattern]) => pattern.test(clean));
  if (rule) return rule[1];
  const exact = EXACT[clean.toLowerCase()];
  return exact ? [exact] : null;
}

// Said in the post, but not a tool anyone could go and get.
const NOT_A_TOOL = /^(pure code|4dgs|4d gaussian splatting \(own\)|water shaders|glsl|open data|sdf|custom sfx|cc0 textures|code-driven motion graphics|engine it wrote itself|webgl2? fallback|.* as reference)$/i;

// What the author said that we have no record for. "Blender MCP" is not enough to say whose connector it was.
export function alsoUsed(name) {
  const clean = name.trim();
  if (/^mcp$/i.test(clean)) return 'an unnamed MCP server';
  if (/^blender (mcp|\(mcp\)|\+ mcp)$/i.test(clean)) return 'an MCP server for Blender';
  if (/not named|not stated|^agent swarm$/i.test(clean)) return 'an unnamed AI agent';
  if (toolIds(clean) || NOT_A_TOOL.test(clean)) return null;
  if (/^webgl ?2?$/i.test(clean)) return 'WebGL';
  return clean.replace(/ \((as claimed|tip|suggested)\)$/i, '');
}
