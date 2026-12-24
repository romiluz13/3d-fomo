const TICKS = ['shared', 'free', 'easy', 'mystery'];
const TEXTS = ['q', 'kind', 'tool'];

export const postIn = (q) => q.match(/\/status(?:es)?\/(\d+)/)?.[1] ?? q.trim().match(/^\d{15,}$/)?.[0] ?? null;

export function pick(orders, f) {
  const q = f.q ?? '';
  const post = postIn(q);
  if (post) return orders.filter((o) => o.id === post);
  const words = q.toLowerCase().split(/\s+/).map((w) => w.replace(/^@/, '')).filter(Boolean);
  return orders.filter((o) => (!f.kind || (f.kind === 'code' ? o.code : o.kind === f.kind)) && (!f.tool || o.tools.includes(f.tool)) && (!f.shared || o.label === 'shared') && (!f.free || o.free) && (!f.easy || o.easy) && (f.mystery || o.label !== 'mystery') && words.every((w) => o.text.includes(w)));
}

export function toSearch(f) {
  const p = new URLSearchParams();
  for (const k of TEXTS) if (f[k]?.trim()) p.set(k, f[k].trim());
  for (const k of TICKS) if (f[k]) p.set(k, '1');
  return p.size ? `?${p}` : '';
}

export function fromSearch(search) {
  const p = new URLSearchParams(search);
  return { ...Object.fromEntries(TEXTS.map((k) => [k, p.get(k) ?? ''])), ...Object.fromEntries(TICKS.map((k) => [k, p.get(k) === '1'])) };
}

// The column of each order: the shortest one so far. `kept` holds the columns of the first orders, which must not move.
export function deal(heights, n, kept = []) {
  const tops = Array(n).fill(0);
  return heights.map((h, i) => {
    const c = kept[i] ?? tops.indexOf(Math.min(...tops));
    tops[c] += h;
    return c;
  });
}

export function tall({ origin, data }) {
  const said = data?.['twttr.embed'];
  return (origin === 'https://platform.twitter.com' && said?.method === 'twttr.private.resize' && said.params?.[0]?.height) || 0;
}
