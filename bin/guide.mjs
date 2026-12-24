// Writes the guide's lists from the data: npm run guide
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { readData } from '../lib/files.mjs';
import { GUIDE, references } from '../lib/guide.mjs';
import { loadWall } from '../lib/load.mjs';
import { ROOT as root } from '../lib/root.mjs';

for (const [name, text] of Object.entries(references({ wall: loadWall(root), tools: readData(root, 'tools'), freeParts: readData(root, 'free-parts', []) }))) {
  writeFileSync(path.join(root, GUIDE, 'references', name), text);
  console.log(`${name}: ${text.length} characters`);
}
