import { loadWall } from '../lib/load.mjs';
import { ROOT } from '../lib/root.mjs';

try {
  console.log(`${loadWall(ROOT).length} entries, no problems`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
