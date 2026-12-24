import { readFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from './serve.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const all = ['box-blender-three-gsap', 'box-r3f-drei', 'box-mp4'];
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : all;
const shots = process.env.SHOTS;
const failures = [];
const fail = (name, msg) => failures.push(`${name}: ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Decodes a screenshot in the page, so no image library is needed.
async function pixels(page) {
  const b64 = await page.screenshot({ encoding: 'base64' });
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const c = new OffscreenCanvas(90, 90);
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 90, 90);
    return Array.from(g.getImageData(0, 0, 90, 90).data);
  }, b64);
}
const changed = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++;
  return n / (a.length / 4);
};
const colours = (a) => {
  const s = new Set();
  for (let i = 0; i < a.length; i += 4) s.add((a[i] >> 4) * 256 + (a[i + 1] >> 4) * 16 + (a[i + 2] >> 4));
  return s.size;
};

async function open(browser, name, url, { reduced = false, noWebgl = false } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: 600, height: 600 });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (noWebgl) await page.evaluateOnNewDocument(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  if (!noWebgl) {
    page.on('console', (m) => m.type() === 'error' && fail(name, `console error: ${m.text()}`));
    page.on('pageerror', (e) => fail(name, `page error: ${e.message}`));
  }
  page.on('requestfailed', (r) => fail(name, `request failed: ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('favicon.ico') && fail(name, `HTTP ${r.status()} ${r.url()}`));
  page.on('request', (r) => !/^(data:|blob:|http:\/\/127\.0\.0\.1)/.test(r.url()) && fail(name, `network request: ${r.url()}`));
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 25000 });
  return page;
}

const state = (page) => page.$eval('#stage', (e) => e.getAttribute('aria-pressed'));
const ready = (page) => page.waitForSelector('#stage[data-ready]', { timeout: 20000 });

async function checkLive(browser, name) {
  const dir = join(here, name, 'dist');
  await stat(join(dir, 'index.html'));
  const { server, url } = await serve(dir);
  try {
    let page = await open(browser, name, url);
    await ready(page);
    await sleep(400);
    const rest = await pixels(page);
    if (shots) await page.screenshot({ path: join(shots, `${name}-rest.png`) });
    if (colours(rest) < 30) fail(name, 'blank canvas');
    await page.mouse.click(300, 330);
    await sleep(700);
    if (shots) await page.screenshot({ path: join(shots, `${name}-mid.png`) });
    await sleep(2500);
    const opened = await pixels(page);
    if (shots) await page.screenshot({ path: join(shots, `${name}-open.png`) });
    if ((await state(page)) !== 'true') fail(name, 'click did not open');
    if (changed(rest, opened) < 0.05) fail(name, 'no visible change after click');
    await page.focus('#stage');
    await page.keyboard.press('Enter');
    await sleep(100);
    if ((await state(page)) !== 'false') fail(name, 'Enter did not close');
    await page.keyboard.press('Space');
    await sleep(100);
    if ((await state(page)) !== 'true') fail(name, 'Space did not open');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await sleep(200);
    const frames = await page.evaluate(() => window.__frames);
    await sleep(500);
    if (!frames || (await page.evaluate(() => window.__frames)) !== frames) fail(name, 'keeps rendering while hidden');
    await page.close();

    page = await open(browser, name, `${url}#open`);
    await ready(page);
    await sleep(1500);
    if ((await state(page)) !== 'true') fail(name, '#open did not open the box');
    if ((await page.evaluate(() => document.activeElement.id)) !== 'stage') fail(name, '#open did not hand over the keyboard');
    await page.close();

    page = await open(browser, name, url, { reduced: true });
    await ready(page);
    await page.mouse.click(300, 330);
    await sleep(400);
    const a = await pixels(page);
    await sleep(700);
    if (changed(a, await pixels(page)) > 0.002) fail(name, 'still moving with reduced motion');
    if (changed(rest, a) < 0.05) fail(name, 'reduced motion: click shows no open state');
    if (shots) await page.screenshot({ path: join(shots, `${name}-reduced.png`) });
    await page.close();

    page = await open(browser, name, url, { noWebgl: true });
    await sleep(500);
    const shown = await page.$eval('#still', (i) => !i.hidden && i.naturalWidth > 0).catch(() => false);
    if (!shown) fail(name, 'no still.webp fallback without WebGL');
    await page.close();

    page = await browser.newPage();
    await page.setViewport({ width: 600, height: 600 });
    await page.setContent(`<iframe style="width:360px;height:560px;border:0" src="${url}"></iframe>`);
    await sleep(1200);
    const frame = page.frames()[1];
    const box = await frame.$eval('#stage', (e) => [e.offsetWidth, e.offsetHeight, document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    if (box.join() !== '360,560,360,560') fail(name, `does not fill iframe: ${box}`);
    if (shots) await page.screenshot({ path: join(shots, `${name}-iframe.png`), clip: { x: 0, y: 0, width: 380, height: 580 } });
    await page.close();
  } finally {
    server.close();
  }
}

async function checkVideo(name) {
  const file = join(here, name, 'box.mp4');
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]));
  const v = info.streams[0];
  const seconds = Number(info.format.duration);
  const got = `${v.width}x${v.height} ${v.codec_name} ${v.pix_fmt} ${v.r_frame_rate}`;
  if (got !== '1080x1080 h264 yuv420p 30/1') fail(name, `video is ${got}`);
  if (seconds < 6 || seconds > 8) fail(name, `video is ${seconds}s`);
  const bytes = await readFile(file);
  if (bytes.length >= 4e6) fail(name, `video is ${bytes.length} bytes`);
  if (bytes.indexOf('moov') > bytes.indexOf('mdat')) fail(name, 'not faststart');
}

let browser;
for (const name of wanted) {
  try {
    if (name === 'box-mp4') await checkVideo(name);
    else {
      browser ??= await launch();
      await checkLive(browser, name);
    }
    const webp = await stat(join(here, name, 'still.webp'));
    if (webp.size >= 150000) fail(name, `still.webp is ${webp.size} bytes`);
  } catch (e) {
    fail(name, e.message.split('\n')[0]);
  }
}
await browser?.close();
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`ok: ${wanted.join(', ')}`);
