import { addPost } from '../lib/add.mjs';
import { ROOT } from '../lib/root.mjs';

const link = process.argv[2];
if (!link) {
  console.error('usage: npm run add -- POST_URL');
  process.exit(1);
}
try {
  const { added, url } = await addPost(link, { root: ROOT });
  console.log(added ? `added to data/inbox.json: ${url}` : `already known: ${url}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
