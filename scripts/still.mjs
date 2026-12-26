// Photographs the live shop for the README, link previews, slow phones and visitors without WebGL: npm run photo
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { visit } from './visit.mjs';

await visit(4311, async (browser, home) => {
  // Wider than most screens: the page crops the sides and keeps the height, so the live shop takes the picture's place without a jump.
  for (const [name, view] of [['shop', { width: 1980, height: 900 }], ['shop-tall', { width: 700, height: 932, deviceScaleFactor: 2 }]]) {
    const page = await browser.newPage();
    await page.setViewport(view);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.goto(home);
    await page.waitForSelector('.street.lit', { timeout: 30000 });
    await page.addStyleTag({ content: '.act, .knobs, .skip { visibility: hidden !important }' });
    await new Promise((ok) => setTimeout(ok, 1000));
    await page.screenshot({ path: 'site/shop/still.png' });
    execFileSync('cwebp', ['-quiet', '-q', '84', 'site/shop/still.png', '-o', `site/shop/${name}.webp`]);
    const { pageSize, ...boards } = JSON.parse(await page.$eval('#facts', (e) => e.textContent));
    writeFileSync('site/shop/photo.json', `${JSON.stringify(boards)}\n`);
    await page.close();
  }
  // Link previews, LinkedIn's among them, want a JPEG of this shape.
  const card = await browser.newPage();
  await card.setViewport({ width: 1200, height: 630 });
  await card.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await card.goto(home);
  await card.waitForSelector('.street.lit', { timeout: 30000 });
  await card.addStyleTag({ content: '.act.card, .row, .note, .sides, .knobs, .skip, .enter { visibility: hidden !important }' });
  await new Promise((ok) => setTimeout(ok, 1000));
  await card.screenshot({ path: 'site/shop/share.jpg', type: 'jpeg', quality: 88 });
  await card.close();
  console.log('site/shop/shop.webp, shop-tall.webp and share.jpg are photos of the live shop');
}).finally(() => rmSync('site/shop/still.png', { force: true }));
