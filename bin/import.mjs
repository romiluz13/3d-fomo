import { importFile } from '../lib/import.mjs';
import { ROOT } from '../lib/root.mjs';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run import -- FILE');
  process.exit(1);
}
const { entries, counts, hidden, unmapped, dropped } = importFile(file, ROOT);
console.log(`${entries.length} entries, ${hidden} hidden; on the wall: ${Object.entries(counts).map(([label, n]) => `${label} ${n}`).join(', ')}`);
for (const [name, ids] of Object.entries(unmapped)) console.log(`unmapped "${name}": ${ids.join(', ')}`);
if (dropped.length) console.log(`no longer in the file, removed: ${dropped.join(', ')}`);
