// Walks the built page as different visitors would: node scripts/journey.mjs [visitor…] (needs Chrome)
import { visit as open } from './visit.mjs';

const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
let bad = 0;
const say = (who, what, ok, seen = '') => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${who}: ${what}${ok ? '' : ` ${JSON.stringify(seen)}`}`);
};

async function arrive(browser, home, who, { width = 1440, height = 900, scale = 1, phone = false, calm = false, at = '', block, answer, before } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const away = [];
  page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith(home) && away.push(r.url()));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.setViewport({ width, height, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone });
  if (calm) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (before) await page.evaluateOnNewDocument(before);
  if (block) {
    await page.setRequestInterception(true);
    page.on('request', (r) => (r.url().startsWith(block) ? (answer ? r.respond({ contentType: 'text/html', body: answer(r.url()) }) : r.abort('blockedbyclient')) : r.continue()));
  }
  await page.goto(home + at);
  await page.waitForSelector('html.ready', { timeout: 40000 });
  await rest(900);
  const shop = () => page.evaluate(() => ({ lit: !!document.querySelector('.street.lit'), picture: getComputedStyle(document.querySelector('.stage img')).visibility, pause: !document.querySelector('.knobs').hidden }));
  const alone = () => say(who, 'nothing is asked of another site', !away.length, away.slice(0, 5));
  return { page, shop, alone, done: async () => (say(who, 'no errors', !errors.length, errors), page.close()) };
}
// How many pixels of the shop changed enough to see. A graphics card may shift one by a single shade while it settles.
async function watch(page) {
  await page.addStyleTag({ content: '.act, .knobs { visibility: hidden !important }' });
  const stage = await page.$('.stage canvas');
  return {
    look: async () => (await rest(500), stage.screenshot({ encoding: 'base64' })),
    // `coarse` looks at the picture a quarter as big and only counts clear differences, so file compression does not count.
    changed: (a, b, coarse = false) => page.evaluate(async (coarse, ...shots) => {
      const [x, y] = await Promise.all(shots.map(async (s) => {
        const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
        const [w, h] = [img.width, img.height].map((n) => Math.round(coarse ? n / 4 : n));
        const g = new OffscreenCanvas(w, h).getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, w, h);
        return g.getImageData(0, 0, w, h).data;
      }));
      let n = 0;
      for (let i = 0; i < x.length; i += 4) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > (coarse ? 40 : 4)) n++;
      return coarse ? (n / x.length) * 4 : n;
    }, coarse, a, b),
  };
}
// Any key ends the opening moment, so a photo taken now shows the painted shop.
const settle = async (page) => (await page.keyboard.press('Shift'), rest(500));
// How much of the shop's red lies behind each of these words: the sign, the awning and the donut.
async function onShop(page, words) {
  await settle(page);
  const boxes = await page.$$eval(words, (all) => all.map((e) => { const text = document.createRange(); text.selectNodeContents(e); return text.getBoundingClientRect(); }).map((r) => [r.x, r.y, r.width, r.height].map(Math.round)));
  const { look } = await watch(page);
  return page.evaluate(async (shot, boxes) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
    const g = new OffscreenCanvas(img.width, img.height).getContext('2d');
    g.drawImage(img, 0, 0);
    const count = ([x, y, w, h]) => {
      const d = g.getImageData(x, y, w, h).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i] - d[i + 1] > 70) n++;
      return n;
    };
    return { behind: boxes.map(count), all: count([0, 0, img.width, img.height]) };
  }, await look(), boxes);
}
const same = (a, b) => a.lit === b.lit && a.picture === b.picture && a.pause === b.pause;
const PICTURE = { lit: false, picture: 'visible', pause: false };

const visitors = {
  'no 3D': async (visit) => {
    const { page, shop, done } = await visit('no 3D', { before: () => (HTMLCanvasElement.prototype.getContext = () => null) });
    const s = await shop();
    say('no 3D', 'the picture stands in for the shop', same(s, PICTURE), s);
    await page.setViewport({ width: 480, height: 320, isMobile: true });
    const behind = await page.$eval('.stage + .act .say', (e) => getComputedStyle(e).backgroundColor);
    say('no 3D', 'on a small screen the words have their own ground', !/, 0\)$/.test(behind), behind);
    await page.setViewport({ width: 1440, height: 900 });
    const count = () => page.$eval('.count', (e) => parseInt(e.textContent, 10));
    const all = await count();
    await page.type('[name=q]', 'blender');
    const found = await count();
    say('no 3D', 'search still works', found > 0 && found < all, { all, found });
    await page.evaluate(() => document.querySelector('.dish [data-serve]').click());
    const box = await page.waitForFrame((f) => f.url().includes('/combos/'), { timeout: 10000 });
    await rest(900);
    say('no 3D', 'an opened box shows its picture', await box.$eval('#still', (i) => !i.hidden && i.naturalWidth > 0));
    await done();
  },
  '3D lost midway': async (visit) => {
    const { page, shop, done } = await visit('3D lost midway');
    const s = await shop();
    say('3D lost midway', 'the shop is live first', same(s, { lit: true, picture: 'hidden', pause: true }), s);
    const { look, changed } = await watch(page);
    const moved = await changed(await look(), await look());
    say('3D lost midway', 'the shop moves until then', moved > 100, moved);
    await page.evaluate(() => document.querySelector('.stage canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await rest(900);
    const after = await shop();
    say('3D lost midway', 'the picture comes back', same(after, PICTURE), after);
    await done();
  },
  'reduced motion': async (visit) => {
    const { page, shop, done } = await visit('reduced motion', { calm: true });
    say('reduced motion', 'the shop is live', (await shop()).lit);
    say('reduced motion', 'links jump instead of gliding', (await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)) === 'auto');
    const { look, changed } = await watch(page);
    const still = async (what) => { const n = await changed(await look(), await look()); say('reduced motion', what, n === 0, n); };
    await still('nothing moves');
    const first = await look();
    await page.evaluate(() => window.scrollTo(0, innerHeight * 2));
    const third = await look();
    const turned = await changed(first, third);
    say('reduced motion', 'scrolling still shows the other views', turned > 100000, turned);
    await still('and they stand still');
    for (const what of ['clay', 'wires', 'paint']) {
      await page.evaluate((v) => document.querySelector(`[name=wear][value=${v}]`).click(), what);
      const now = await changed(third, await look());
      say('reduced motion', what === 'paint' ? 'the paint comes back exactly' : `the shop can be seen in ${what}`, what === 'paint' ? now === 0 : now > 200000, now);
    }
    await done();
  },
  'keyboard': async (visit) => {
    // A stand-in for X's post, with links of its own, so the walk does not depend on how fast X answers.
    const post = `<a href="#">one</a><a href="#">two</a><script>for (const m of [{ method: 'twttr.private.initialized' }, { method: 'twttr.private.resize', params: [{ height: 400 }] }]) parent.postMessage({ 'twttr.embed': m }, '*')</script>`;
    const { page, alone, done } = await visit('keyboard', { block: 'https://platform.twitter.com/', answer: () => post });
    alone();
    const path = [];
    for (let i = 0; i < 70; i++) {
      await page.keyboard.press('Tab');
      await rest(70);
      path.push(
        await page.evaluate(() => {
          const e = document.activeElement;
          const shown = e.type === 'radio' ? e.nextElementSibling : e;
          const r = shown.getBoundingClientRect();
          const s = getComputedStyle(shown);
          const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2)));
          return { what: `${e.tagName.toLowerCase()} ${(e.textContent || e.name || e.className).trim().slice(0, 28)}`, seen: r.width > 0 && r.bottom > 0 && r.top < innerHeight, ring: s.outlineStyle !== 'none' || s.boxShadow !== 'none', covered: !!top && !shown.contains(top) && !top.contains(shown) ? top.className || top.tagName : '' };
        }),
      );
    }
    const walked = { drawn: await page.$$eval('.post iframe', (all) => all.length), cards: path.filter((p) => p.what.startsWith('a @')).length, inside: path.filter((p) => p.what.startsWith('iframe')).length };
    say('keyboard', 'Tab passes a post on the wall without going into it', walked.drawn > 0 && walked.cards > 1 && !walked.inside, walked);
    say('keyboard', '70 presses of Tab never get stuck', path.every((p, i) => i < 2 || p.what !== path[i - 1].what || p.what !== path[i - 2].what), path.map((p) => p.what));
    for (const [what, test] of [['focus is on screen', (p) => p.seen], ['focus has a visible ring', (p) => p.ring], ['nothing covers the focus', (p) => !p.covered]]) say('keyboard', what, path.every(test), path.filter((p) => !test(p)).slice(0, 5));
    await page.evaluate(() => document.querySelector('.dish a').focus());
    const back = [];
    await page.keyboard.down('Shift');
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      await rest(500); // the text takes a quarter of a second to come back
      back.push(await page.evaluate(() => [document.activeElement.textContent.trim().slice(0, 28), getComputedStyle(document.activeElement.closest('.say') ?? document.body).opacity]));
    }
    await page.keyboard.up('Shift');
    say('keyboard', 'going back never lands on a text that has left', back.some(([what]) => /^See the/.test(what)) && back.every(([, opacity]) => opacity === '1'), back);
    await done();
  },
  'phone': async (visit) => {
    const { page, shop, alone, done } = await visit('phone', { width: 390, height: 844, scale: 3, phone: true });
    say('phone', 'the shop is live', (await shop()).lit);
    const wide = (await page.evaluate(() => document.documentElement.scrollWidth)) - 390;
    say('phone', 'nothing sticks out sideways', wide <= 0, wide);
    alone();
    await page.evaluate(() => document.querySelector('.orders').scrollIntoView({ behavior: 'instant' }));
    await page.waitForSelector('.post iframe', { timeout: 5000 }).catch(() => {});
    await rest(200);
    const shown = await page.evaluate(() => ({ boxes: document.querySelectorAll('.post').length, frames: document.querySelectorAll('.post iframe').length }));
    say('phone', 'the wall has no switch for the posts', !(await page.$('[name=posts], [data-post]')));
    say('phone', 'posts load by themselves, and only near the screen', shown.frames > 0 && shown.frames < 6 && shown.boxes === 12, shown);
    await page.waitForFunction(() => [...document.querySelectorAll('.post iframe')].some((f) => /px/.test(f.parentNode.style.height)), { timeout: 20000 }).catch(() => {});
    await rest(6000);
    const kept = await page.evaluate(() => ({ drawn: [...document.querySelectorAll('.post iframe')].filter((f) => /px/.test(f.parentNode.style.height)).length, links: document.querySelectorAll('.post a').length }));
    say('phone', 'a real post from X is drawn, and is still there six seconds later', kept.drawn > 0 && !kept.links, kept);
    const order = await page.$$eval('.again button, .again a', (all) => all.map((e) => Math.round(e.getBoundingClientRect().top + scrollY)));
    say('phone', 'the second film’s buttons are reached from top to bottom', order.length === 3 && order.every((y, i) => !i || y > order[i - 1]), order);
    const small = await page.$$eval('button, .button, .kinds span, .tick, select, input[type=search]', (all) => all.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 24).map((e) => `${e.textContent.trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().height)}`));
    say('phone', 'every button is at least 24 px tall', !small.length, [...new Set(small)].slice(0, 8));
    await done();
  },
  'short phone': async (visit) => {
    for (const [width, height] of [[375, 450], [375, 553], [360, 640], [393, 659], [667, 375], [480, 320]]) {
      const { page, done } = await visit('short phone', { width, height, phone: true });
      const red = await onShop(page, '.stage + .act h1, .stage + .act p, .stage + .act .row > *');
      say('short phone', `no words lie on the shop, ${width} by ${height}`, red.all > 1000 && red.behind.every((n) => n < 60), red);
      await done();
    }
  },
  'agents': async (visit) => {
    const sizes = [[1440, 900], [1000, 700], [390, 844], [375, 553], [320, 568], [844, 340], [480, 320], [320, 256]];
    const { page, alone, done } = await visit('agents');
    for (const [width, height] of sizes) {
      await page.setViewport({ width, height });
      await rest(300);
      const hit = await page.evaluate(() => {
        const box = (e) => e.getBoundingClientRect();
        const own = box(document.querySelector('.sides'));
        const words = [...document.querySelectorAll('.stage + .act h1, .stage + .act p, .stage + .act .row > *, .knobs')].filter((e) => {
          const r = document.createRange();
          r.selectNodeContents(e);
          // The box of a line reaches above and below its letters.
          return [...r.getClientRects()].some((q) => q.width && q.left < own.right && q.right > own.left && q.top + q.height * 0.18 < own.bottom && q.bottom - q.height * 0.18 > own.top);
        });
        return { covered: words.map((e) => e.textContent.trim().slice(0, 30)), inside: own.right <= innerWidth && own.top >= 0 };
      });
      say('agents', `the way to the page for agents covers no words, ${width} by ${height}`, !hit.covered.length && hit.inside, hit);
    }
    await page.setViewport({ width: 1440, height: 900 });
    await Promise.all([page.waitForNavigation(), page.click('.sides a[href="agents/"]')]);
    say('agents', 'one press leads to the page for agents', new URL(page.url()).pathname.endsWith('/agents/'), page.url());
    const wide = [];
    for (const [width, height] of sizes) {
      await page.setViewport({ width, height });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) wide.push([width, over]);
    }
    say('agents', 'its page fits every screen', !wide.length, wide);
    await page.evaluate(() => (navigator.clipboard.writeText = async (t) => (window.copied = t)));
    await page.click('.hand .button');
    const copied = await page.evaluate(() => window.copied);
    say('agents', 'the button copies the line with the address', /llms\.txt/.test(copied), copied);
    const lost = await page.evaluate(async () => {
      const all = [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)).concat(new URL('../llms.txt', location.href).href);
      const answers = await Promise.all([...new Set(all)].map(async (h) => [h, await (await fetch(h)).text()]));
      return answers.filter(([h, text]) => (/\.(md|txt)$/.test(h) ? !text.startsWith('# ') : !text)).map(([h]) => h);
    });
    say('agents', 'every file it links is there and is plain text', !lost.length, lost);
    await page.setJavaScriptEnabled(false);
    await page.reload();
    const still = await page.evaluate(() => [document.querySelector('#guide').innerText.length, document.querySelector('.give code').innerText.length, document.querySelectorAll('.button').length && getComputedStyle(document.querySelector('.button')).display]);
    say('agents', 'without scripts the guide and the line are there, and no dead button', still[0] > 3000 && still[1] > 100 && still[2] === 'none', still);
    alone();
    await done();
  },
  'opening': async (visit) => {
    for (const [width, height] of [[390, 844], [375, 667], [844, 390], [1440, 900], [1920, 940]]) {
      const { page, shop, done } = await visit('opening', { width, height, phone: width < 860 });
      say('opening', `the shop is live, ${width} by ${height}`, (await shop()).lit);
      await settle(page);
      await page.evaluate(() => document.querySelector('.hold').click());
      const { look, changed } = await watch(page);
      const live = await look();
      await page.addStyleTag({ content: '.stage canvas { opacity: 0 !important; transition: none !important } .stage img { visibility: visible !important; transition: none !important }' });
      const picture = await look();
      const part = Math.round((await changed(live, picture, true)) * 1000) / 10;
      say('opening', `the live shop stands where its picture stood, ${width} by ${height}: ${part}% differs`, part < 4, part);
      await done();
    }
    const { page, done } = await visit('opening');
    const says = (what) => page.waitForFunction((w) => document.querySelector(`.knobs [value=${w}]`).checked, { timeout: 4000 }, what).then(() => true, () => false);
    say('opening', 'the switch says clay while the shop is clay, and paint again after', (await says('clay')) && (await says('paint')));
    const at = await page.evaluate(async () => {
      document.querySelector('[data-show]').click();
      await new Promise((ok) => setTimeout(ok, 150));
      return [Math.round(document.querySelector('#orders').getBoundingClientRect().top), innerHeight];
    });
    say('opening', 'the button to the posts goes straight to them', at[0] < at[1], at);
    // Where the mouse can press the donut: the middle of every place that says so.
    const donut = async (screens) => {
      await page.evaluate((s) => scrollTo({ top: s * innerHeight, behavior: 'instant' }), screens);
      await rest(1200);
      const hits = [];
      for (let y = 20; y < 520; y += 20) for (let x = 900; x < 1440; x += 30) {
        await page.mouse.move(x, y);
        if (await page.evaluate(() => document.querySelector('.stage canvas').style.cursor === 'pointer')) hits.push(y);
      }
      return hits.length ? hits.reduce((a, b) => a + b) / hits.length : null;
    };
    const [whole, leaving] = [await donut(3), await donut(3.3)];
    // The page has moved 270 px, and the shop goes at half that speed.
    say('opening', 'the donut is pressed where it is seen, also while the shop leaves', whole !== null && leaving !== null && Math.abs(whole - leaving - 135) < 25, [whole, leaving]);
    await done();
  },
  'X blocked': async (visit) => {
    const { page, done } = await visit('X blocked', { at: '#wall', block: 'https://platform.twitter.com/' });
    const note = await page.waitForSelector('.post a', { timeout: 15000 }).then((a) => a.evaluate((e) => [e.textContent, e.href]), (e) => e.message);
    await rest(500);
    const left = await page.$$eval('.post iframe', (all) => all.filter((f) => f.getBoundingClientRect().top < innerHeight).length);
    say('X blocked', 'a post that cannot load becomes a link to it', /^https:\/\/x\.com\/i\/status\/\d+$/.test(note[1]) && left === 0, { note, left });
    await done();
  },
  'X answers': async (visit) => {
    // The first post is gone for good. X fails once on the second, and then has it.
    const asked = [];
    const speak = (...said) => `<script>for (const m of ${JSON.stringify(said)}) parent.postMessage({ 'twttr.embed': m }, '*')</script>`;
    const { page, done } = await visit('X answers', { at: '#wall', block: 'https://platform.twitter.com/', answer: (url) => {
      const id = new URL(url).searchParams.get('id');
      asked.push(id);
      const [first, second] = new Set(asked);
      return id === first || (id === second && asked.filter((a) => a === id).length === 1) ? speak({ method: 'twttr.private.initialized' }, { method: 'twttr.private.no_results' }) : speak({ method: 'twttr.private.initialized' }, { method: 'twttr.private.resize', params: [{ height: 333 }] });
    } });
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await rest(300);
    await page.evaluate(() => document.querySelector('[data-show]').click());
    await rest(8000);
    const land = await page.evaluate(() => ({ off: Math.round(document.querySelector('.dealt .ticket').getBoundingClientRect().top), posts: [...document.querySelectorAll('.post iframe')].filter((f) => f.getBoundingClientRect().top < innerHeight * 0.6).length }));
    say('X answers', '“See the posts” lands on the first orders, with their posts on screen', land.off > 0 && land.off < 120 && land.posts > 1, land);
    const seen = await page.$$eval('.post', (all) => all.filter((p) => p.firstChild).map((p) => [p.dataset.of, p.firstChild.tagName, p.offsetHeight]));
    const [first, second] = new Set(asked);
    const gone = seen.find(([id]) => id === first);
    const good = seen.filter(([id]) => id !== first);
    say('X answers', 'a post X no longer has becomes a link', gone?.[1] === 'A' && gone[2] < 100, gone);
    say('X answers', 'a post X failed to find once is asked for again', good.some(([id, tag]) => id === second && tag === 'IFRAME'), seen);
    say('X answers', 'every other post stays, at its own height', good.length > 1 && good.every(([, tag, tall]) => tag === 'IFRAME' && tall === 333), good);
    await done();
  },
  'phone sideways': async (visit) => {
    const { page, shop, done } = await visit('phone sideways', { width: 844, height: 340, scale: 2, phone: true });
    say('phone sideways', 'the shop is live', (await shop()).lit);
    const seen = await page.evaluate(async () => {
      const text = document.querySelector('.act .say');
      const button = text.querySelector('.button');
      const go = async (top) => (scrollTo({ top, behavior: 'instant' }), new Promise((ok) => setTimeout(ok, 80)));
      const from = Math.max(0, button.getBoundingClientRect().bottom + scrollY - innerHeight + 8);
      await go(from);
      const left = () => 1 - (+getComputedStyle(text).getPropertyValue('--gone') || 0);
      const opened = left();
      const ghosts = [];
      let least = 1;
      for (let y = from; button.getBoundingClientRect().top > 0; y += 20) {
        await go(y);
        const r = button.getBoundingClientRect();
        least = Math.min(least, left());
        if (left() < 0.05 && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) ghosts.push([y, left()]);
      }
      return { opened, least, ghosts: ghosts.slice(0, 3) };
    });
    for (const [width, height] of [[320, 256], [480, 320], [667, 320], [667, 375], [740, 360], [932, 430], [844, 340]]) {
      await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      // Read too soon, the page still has the layout of the size before.
      await rest(300);
      const low = await page.$eval('.act .button', (e) => Math.round(e.getBoundingClientRect().bottom - innerHeight));
      if (width > 600) say('phone sideways', `the first button is on screen at once, ${width} by ${height}`, low <= 0, low);
      const thin = await page.$$eval('.act .say', (all) => all.map((e) => [e.clientWidth, e.scrollWidth]).filter(([w, all]) => w < 170 || all > w));
      say('phone sideways', `every text has room, ${width} by ${height}`, !thin.length, thin);
      const ground = await page.$eval('.stage + .act .say', (e) => getComputedStyle(e).backgroundColor);
      say('phone sideways', `the first words keep their own ground while the shop moves, ${width} by ${height}`, !/, 0\)$/.test(ground), ground);
      const under = [];
      for (const stop of [0, 1, 2, 3]) {
        await page.evaluate((s) => scrollTo({ top: innerHeight * s, behavior: 'instant' }), stop);
        await rest(500);
        under.push(...(await page.$$eval('.knobs .kinds span, .knobs .hold', (all) => all.filter((e) => {
          const r = e.getBoundingClientRect();
          return !r.width || !e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).map((e) => e.textContent))).map((what) => [stop, what]));
      }
      say('phone sideways', `every control can be pressed at every stop, ${width} by ${height}`, !under.length, under);
    }
    say('phone sideways', 'the first button can be read once it is on screen', seen.opened === 1, seen);
    say('phone sideways', 'the text leaves, and then its button cannot be pressed', seen.least < 0.05 && !seen.ghosts.length, seen);
    await done();
  },
  'cards': async (visit) => {
    for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
      const watchCards = () => {
        window.early = 0;
        const look = () => {
          for (const e of document.querySelectorAll('.act.card .say')) if (scrollY === 0 && e.getBoundingClientRect().top < innerHeight && +getComputedStyle(e).opacity > 0.05) window.early++;
          requestAnimationFrame(look);
        };
        look();
      };
      const { page, done } = await visit('cards', { width, height, phone: width < 860, before: watchCards });
      const early = await page.evaluate(() => window.early);
      say('cards', `no card shows before the walk starts, ${width} by ${height}`, early === 0, early);
      const seen = [];
      const down = Array.from({ length: 31 }, (_, i) => i / 10);
      for (const at of [...down, 2.7, 2.1, 1.9, 1.4, 1, 0.8, 0.3, 0]) {
        await page.evaluate((s) => scrollTo({ top: (s / 3) * (document.querySelector('.street').offsetHeight - document.querySelector('.stage').clientHeight), behavior: 'instant' }), at);
        await rest(400);
        seen.push(...(await page.$$eval('.act.card .say', (all) => all.map((e, i) => {
          const { top, bottom } = e.getBoundingClientRect();
          return { i, top: Math.round(top), cut: top < 0 || bottom > innerHeight, there: top < innerHeight && bottom > 0 && +getComputedStyle(e).opacity > 0.05 };
        }))).filter((c) => c.there).map((c) => ({ ...c, at: +at.toFixed(1) })));
      }
      const cut = seen.filter((c) => c.cut).map((c) => [c.i, c.at, c.top]);
      const moved = [0, 1, 2].filter((i) => { const tops = seen.filter((c) => c.i === i).map((c) => c.top); return tops.length < 5 || Math.max(...tops) - Math.min(...tops) > 2; }).map((i) => seen.filter((c) => c.i === i).map((c) => [i, c.at, c.top]));
      say('cards', `every card stands still and whole for as long as it can be seen, ${width} by ${height}`, !cut.length && !moved.length, { cut, moved });
      await done();
    }
  },
  'films': async (visit) => {
    const { page, done } = await visit('films');
    const films = await page.$$('[data-serve=film]');
    say('films', 'there are films to play', films.length > 0);
    for (const b of films) {
      const plate = await b.evaluateHandle((e) => e.closest('.plate'));
      await b.evaluate((e) => (e.scrollIntoView({ block: 'center', behavior: 'instant' }), e.click()));
      const plays = await page.waitForFunction((p) => { const v = p.querySelector('video'); return v?.currentTime > 0.2 && v.src.slice(0, 5); }, { timeout: 8000 }, plate).then((h) => h.jsonValue(), (e) => e.message);
      say('films', `a film plays without asking the host for pieces: ${await b.evaluate((e) => e.getAttribute('href'))}`, plays === 'blob:', plays);
    }
    await done();
  },
  'laptop': async (visit) => {
    const { page, done } = await visit('laptop', { scale: 2 });
    const ends = await page.evaluate(() => ({ gap: parseFloat(getComputedStyle(document.querySelector('.dealt .ticket')).marginBottom), columns: [...document.querySelectorAll('.dealt > div')].map((c) => c.offsetHeight), tallest: Math.max(...[...document.querySelectorAll('.dealt .ticket')].map((t) => t.offsetHeight)) }));
    say('laptop', 'no column of the wall ends a whole card short', ends.columns.length > 2 && Math.max(...ends.columns) - Math.min(...ends.columns) < ends.tallest + ends.gap, ends);
    const times = await page.evaluate(() => new Promise((ok) => {
      const t = [];
      const f = (n) => (t.push(n), t.length < 121 ? requestAnimationFrame(f) : ok(t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b)));
      requestAnimationFrame(f);
    }));
    console.log(`     laptop: middle frame ${times[60].toFixed(1)} ms, slowest of 120 ${times.at(-1).toFixed(1)} ms`);
    await page.evaluate(() => { const f = document.querySelector('.filters'); f.q.value = 'blender'; f.q.dispatchEvent(new Event('input', { bubbles: true })); f.q.value = ''; f.q.dispatchEvent(new Event('input', { bubbles: true })); });
    const more = await page.evaluate(() => {
      const where = () => new Map([...document.querySelectorAll('.dealt .ticket')].map((t) => [t, [...document.querySelectorAll('.dealt > div')].indexOf(t.parentNode)]));
      const before = where();
      document.querySelector('.more button').click();
      const after = where();
      return { first: before.size, all: after.size, moved: [...before].filter(([t, c]) => after.get(t) !== c).length, focus: document.activeElement.closest('.ticket') && !before.has(document.activeElement.closest('.ticket')) };
    });
    say('laptop', '“Show more” adds orders, moves none, and lands on the first new one', more.all > more.first && !more.moved && more.focus === true, more);
    const slid = await page.evaluate(async () => {
      const covered = [];
      for (const el of document.querySelectorAll('.again h2, .again .lead')) {
        for (const up of [0.1, 0.4, 0.8]) {
          scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * up, behavior: 'instant' });
          await new Promise((ok) => setTimeout(ok, 200));
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + 60, r.y + r.height / 2);
          if (!el.contains(top)) covered.push([el.tagName, up, top?.className || top?.tagName]);
        }
      }
      return covered;
    });
    say('laptop', 'nothing slides over the words of the second film', !slid.length, slid);
    const boxes = await page.$$('.dish [data-serve=live]');
    say('laptop', 'two live boxes are on the counter', boxes.length === 2, boxes.length);
    for (const link of boxes) {
      const id = await link.evaluate((e) => (e.scrollIntoView({ block: 'center', behavior: 'instant' }), new URL(e.href).pathname));
      await rest(300);
      await link.evaluate((e) => {
        window.empty = 0;
        const plate = e.closest('.plate');
        const look = () => {
          const box = plate.querySelector('iframe');
          if (box?.contentDocument?.querySelector('[data-ready]')) return;
          if (box && +getComputedStyle(box).opacity > 0.05) window.empty++;
          requestAnimationFrame(look);
        };
        look();
      });
      await link.click();
      const opened = await page.waitForFrame((f) => f.url().includes(id), { timeout: 8000 }).then((f) => f.waitForSelector('[aria-pressed="true"]', { timeout: 8000 })).then(() => true, (e) => e.message);
      say('laptop', `one press opens ${id.split('/')[2]}`, opened === true, opened);
      const empty = await page.evaluate(() => window.empty);
      say('laptop', `the picture stays until ${id.split('/')[2]} is drawn`, empty === 0, empty);
    }
    await done();
  },
};

// Three browsers at once; the frame times are measured alone, so nothing disturbs them.
const only = process.argv.slice(2);
const walk = (port, names) => {
  const wanted = names.filter((n) => !only.length || only.includes(n));
  return wanted.length && open(port, async (browser, home) => {
    for (const n of wanted) await visitors[n]((...a) => arrive(browser, home, ...a));
  });
};
const unknown = only.filter((n) => !visitors[n]);
if (unknown.length) throw new Error(`No such visitor: ${unknown.join(', ')}. Choose from ${Object.keys(visitors).join(', ')}.`);
// All three are waited for: stopping at the first failure would leave the other browsers running.
const walks = await Promise.allSettled([walk(4314, ['no 3D', 'keyboard', 'X blocked', 'agents']), walk(4315, ['3D lost midway', 'reduced motion', 'phone', 'X answers']), walk(4317, ['phone sideways', 'short phone', 'films', 'opening', 'cards'])]);
const failed = walks.find((w) => w.status === 'rejected');
if (failed) throw failed.reason;
await walk(4314, ['laptop']);
console.log(bad ? `${bad} problems` : 'every visitor got through');
// Seen once: the pipes of a closed browser stayed open and kept this script waiting for ever.
process.exit(bad ? 1 : 0);
