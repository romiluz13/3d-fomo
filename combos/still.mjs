// Photographs a built combo with its box closed and open: node still.mjs <folder>
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from './serve.mjs';

const dir = join(fileURLToPath(new URL('.', import.meta.url)), process.argv[2]);
const { server, url } = await serve(join(dir, 'dist'));
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 1200 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#stage[data-ready]', { timeout: 30000 });
  await page.addStyleTag({ content: '#hint { display: none }' });
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: join(dir, 'closed.webp'), type: 'webp', quality: 82 });
  await page.focus('#stage');
  await page.keyboard.press('Enter');
  await new Promise((r) => setTimeout(r, 4500));
  await page.screenshot({ path: join(dir, 'still.webp'), type: 'webp', quality: 82 });
  await copyFile(join(dir, 'still.webp'), join(dir, 'dist', 'still.webp'));
} finally {
  await browser.close();
  server.close();
}
