import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export function packagesIn(meta) {
  const dirs = new Set();
  for (const o of Object.values(meta.outputs))
    for (const [file, { bytesInOutput }] of Object.entries(o.inputs)) {
      const dir = bytesInOutput > 0 && file.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0];
      if (dir) dirs.add(dir);
    }
  return [...dirs].sort();
}

export const licencesOf = (dirs) =>
  dirs
    .map((dir) => {
      const { name, version, license } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
      const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
      return `${name} ${version} (${license})\n\n${file ? readFileSync(path.join(dir, file), 'utf8').trim() : 'The package has no licence file of its own.'}\n`;
    })
    .join('\n\n');
