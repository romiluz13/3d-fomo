// Films a walk through the built page, one exact frame at a time: node scripts/film.mjs OUT.mp4 [--sample]
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { visit } from './visit.mjs';

const out = process.argv[2];
if (!out) {
  console.error('usage: node scripts/film.mjs OUT.mp4 [--sample]');
  process.exit(1);
}
const sample = process.argv.includes('--sample');
const FPS = 30;
const W = 1920;
const H = 1080;
const frames = mkdtempSync(path.join(tmpdir(), '3dfomo-film-'));

// The page runs on this clock once it is taken, so a slow computer still gives an even film.
const clock = () => {
  const real = { now: performance.now.bind(performance), date: Date.now, raf: window.requestAnimationFrame.bind(window), cancel: window.cancelAnimationFrame.bind(window) };
  let taken = false;
  let t = 0;
  let base = 0;
  let n = 0;
  let queue = new Map();
  performance.now = () => (taken ? t : real.now());
  Date.now = () => (taken ? base + t : real.date());
  window.requestAnimationFrame = (f) => {
    const id = ++n;
    queue.set(id, f);
    if (!taken) real.raf((at) => !taken && queue.delete(id) && f(at));
    return id;
  };
  window.cancelAnimationFrame = (id) => queue.delete(id);
  window.__take = () => {
    t = real.now();
    base = real.date() - t;
    taken = true;
  };
  window.__step = (ms) => {
    t += ms;
    const now = queue;
    queue = new Map();
    for (const f of now.values()) f(t);
  };
};

const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
await visit(4313, async (browser, home) => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(clock);
  await page.setViewport({ width: W, height: H });
  await page.goto(home);
  await page.waitForSelector('html.ready .street.lit', { timeout: 60000 });
  await page.addStyleTag({ content: '.hold { display: none !important } html { scroll-behavior: auto !important; scrollbar-width: none }' });
  // The page's own opening goes from paint to clay and back. A press on clay before its end changes nothing.
  for (const look of ['clay', 'paint']) await page.waitForSelector(`[name=wear][value=${look}]:checked`, { timeout: 20000 });
  await new Promise((ok) => setTimeout(ok, 1500));

  await page.evaluate(() => document.querySelector('[name=wear][value=clay]').click());
  await new Promise((ok) => setTimeout(ok, 1500));

  const stops = await page.evaluate(() => {
    const top = (s) => document.querySelector(s).getBoundingClientRect().top + scrollY;
    return { menu: innerHeight, boxes: innerHeight * 2, donut: innerHeight * 3, kitchens: top('.menu') - 90, again: top('.again') + 150, wall: top('.wall'), end: top('.wall') + innerHeight * 2.4 };
  });
  // [seconds, scroll to]: hold, then travel
  const plan = [[2.8, 0], [1.9, stops.menu], [1.5, stops.menu], [1.7, stops.boxes], [0.8, stops.boxes], [1.7, stops.donut], [3, stops.donut], [1.5, stops.kitchens], [3.6, stops.kitchens], [1.5, stops.again], [3.4, stops.again], [1.4, stops.wall], [1.2, stops.wall], [2.6, stops.end]];
  const total = plan.reduce((s, [d]) => s + d, 0);
  const at = (t) => {
    let from = 0;
    for (const [d, to] of plan) {
      if (t <= d) return from + (to - from) * ease(t / d);
      t -= d;
      from = to;
    }
    return from;
  };
  const opens = plan.slice(0, 8).reduce((s, [d]) => s + d, 0) + 0.2;
  const count = Math.round(total * FPS);
  const wanted = sample ? new Set(Array.from({ length: 24 }, (_, i) => Math.round(((i + 0.5) * count) / 24))) : null;
  if (sample) mkdirSync(out, { recursive: true });

  if (!(await page.$('[name=wear][value=clay]:checked'))) throw new Error('The film would not open on clay');
  await page.evaluate(() => window.__take());
  // It opens on bare clay and the paint pours on. At the donut only the wires are left, for a moment.
  const donut = plan.slice(0, 6).reduce((s, [d]) => s + d, 0);
  const wear = [[0.6, 'paint'], [donut + 0.3, 'wires'], [donut + 1.9, 'paint']];
  const second = plan.slice(0, 9).reduce((s, [d]) => s + d, 0) + 0.6;
  let opened = false;
  let playing = false;
  for (let i = 0; i < count; i++) {
    const t = i / FPS;
    if (!opened && t >= opens) {
      opened = true;
      await page.evaluate(() => document.querySelectorAll('.dish [data-serve]')[1].click());
      const frame = await page.waitForFrame((f) => f.url().includes('box-r3f-drei'), { timeout: 20000 });
      await frame.waitForSelector('#stage[data-ready]', { timeout: 30000 });
      await frame.waitForFunction(() => document.querySelector('#stage').getAttribute('aria-pressed') === 'true', { timeout: 10000, polling: 100 });
      await frame.evaluate(() => window.__take());
    }
    if (!playing && t >= second) {
      playing = true;
      await page.evaluate(() => document.querySelector('.again [data-serve]').click());
      await page.waitForFunction(() => document.querySelector('.again video')?.readyState > 3, { timeout: 20000, polling: 100 });
    }
    // A video keeps its own time, so it is set to the film's.
    if (playing) await page.evaluate(async (at) => {
      const v = document.querySelector('.again video');
      if (!v) return;
      v.controls = false;
      v.pause();
      v.currentTime = at;
      await new Promise((ok) => v.addEventListener('seeked', ok, { once: true }));
    }, t - second + 1 / FPS);
    if (wear.length && t >= wear[0][0]) await page.evaluate((v) => document.querySelector(`[name=wear][value=${v}]`).click(), wear.shift()[1]);
    await page.evaluate((y) => window.scrollTo(0, y), at(t));
    for (const f of page.frames()) {
      try {
        await f.evaluate((ms) => window.__step?.(ms), 1000 / FPS);
      } catch (e) {
        // The page closes a box that has left the screen, sometimes just before its turn.
        if (f === page.mainFrame()) throw e;
      }
    }
    if (!wanted) await page.screenshot({ path: path.join(frames, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 95 });
    else if (wanted.has(i)) await page.screenshot({ path: path.join(out, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 85 });
  }
  if (!sample) execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(frames, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-vf', 'scale=out_range=tv,format=yuv420p', '-color_range', 'tv', '-movflags', '+faststart', out]);
  console.log(`${out}: ${count} frames, ${total.toFixed(1)} seconds`);
}).finally(() => rmSync(frames, { recursive: true, force: true }));
