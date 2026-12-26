import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const made = [];
const clean = () => made.forEach((dir) => rmSync(dir, { recursive: true, force: true }));
// Not after(): a test file that throws while loading gets neither that nor 'exit', only the monitor.
process.on('exit', clean);
process.on('uncaughtExceptionMonitor', clean);

export function tempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), 'fomo-'));
  made.push(dir);
  return dir;
}
