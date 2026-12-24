import { refresh } from '../lib/refresh.mjs';
import { ROOT } from '../lib/root.mjs';

const { posts, gone, added, failed } = await refresh({ root: ROOT });
console.log(`posts: ${posts.ok} ok, ${posts.failed} failed, ${posts.skipped} not checked; newly gone: ${gone.join(', ') || 'none'}`);
console.log(`inbox: ${added} new`);
for (const reason of failed) console.error(`failed source, old data kept: ${reason}`);
process.exitCode = failed.length ? 1 : 0;
