import { readData, writeData } from './files.mjs';
import { get, oembedUrl } from './http.mjs';
import { postKey } from './validate.mjs';

const POST = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w+)\/status\/(\d+)/;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', mdash: '—', nbsp: ' ' };

const decode = (text) =>
  text.replace(/&(#x?[\da-f]+|\w+);/gi, (all, name) => {
    if (name[0] !== '#') return ENTITIES[name] ?? all;
    return String.fromCodePoint(Number(name[1] === 'x' ? `0x${name.slice(2)}` : name.slice(1)));
  });

function readEmbed({ author_url, html }) {
  const body = html.match(/<p[^>]*>(.*?)<\/p>/s)?.[1] ?? '';
  const stamp = html.match(/>([A-Z][a-z]+ \d{1,2}, \d{4})<\/a>\s*<\/blockquote>/)?.[1];
  return {
    author: author_url.replace(/\/+$/, '').split('/').pop(),
    date: stamp ? new Date(`${stamp} UTC`).toISOString().slice(0, 10) : null,
    text: decode(body.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).trim(),
  };
}

export async function addPost(link, { root, fetch = globalThis.fetch, now = new Date() }) {
  const match = link.match(POST);
  if (!match) throw new Error(`not an X post link: ${link}`);
  const url = `https://x.com/${match[1]}/status/${match[2]}`;
  const inbox = readData(root, 'inbox', []);
  const known = [...inbox, ...readData(root, 'entries', [])].some((c) => postKey(c.url) === match[2]);
  if (known) return { added: false, url };

  const response = await get(fetch, oembedUrl(url));
  if (!response.ok) throw new Error(`X oEmbed answered ${response.status} for ${url}`);
  const { author, date, text } = readEmbed(await response.json());
  const first = text.split('\n')[0];
  const candidate = {
    url,
    title: first.length < 80 ? first : `${first.slice(0, 78)}…`,
    source: 'x',
    found: now.toISOString().slice(0, 10),
    author,
    date,
    text,
  };
  writeData(root, 'inbox', [...inbox, candidate]);
  return { added: true, url, candidate };
}
