const HEADERS = { 'user-agent': '3d-fomo-refresh' };

export const get = (fetch, url) => fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) });

export const oembedUrl = (postUrl) => `https://publish.twitter.com/oembed?url=${encodeURIComponent(postUrl)}&omit_script=1`;
