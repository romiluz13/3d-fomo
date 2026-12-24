// Serves the built site and opens it in a real browser, and closes both whatever happens.
// With AT=https://… it opens that address instead and serves nothing.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

export async function visit(port, walk) {
  const at = process.env.AT && new URL(process.env.AT).href;
  const server = at ? null : spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'] });
  // Another visit may fail and end the whole script before this one reaches its `finally`.
  const stop = () => server?.kill();
  process.once('exit', stop);
  let browser;
  try {
    if (server) await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => Promise.reject(new Error(`The site could not be served on port ${port}`)))]);
    const executablePath = process.env.CHROME_PATH || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
    browser = await puppeteer.launch({ executablePath, headless: true, args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
    return await walk(browser, at || `http://127.0.0.1:${port}/`);
  } finally {
    await browser?.close();
    stop();
    process.off('exit', stop);
  }
}
