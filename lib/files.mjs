import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';

export function readData(root, name, fallback) {
  const file = `data/${name}.json`;
  try {
    return JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw new Error(`cannot read ${file}: ${error.code ?? error.message}`);
  }
}

export function writeData(root, name, value) {
  const file = path.join(root, `data/${name}.json`);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
}
