import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer } from 'node:http';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../site/dist');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2', glb: 'model/gltf-binary', mp4: 'video/mp4', json: 'application/json', png: 'image/png', txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8' };
const port = Number(process.env.PORT) || 4310;

createServer((req, res) => {
  let file;
  try {
    file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  } catch {
    return res.writeHead(400).end('That address does not make sense');
  }
  if (file.startsWith(root) && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(root) || file.includes('\0') || !existsSync(file)) return res.writeHead(404).end('Not here');
  const { size } = statSync(file);
  const type = TYPES[file.split('.').pop()] || 'application/octet-stream';
  // Like the host we publish on: it answers a request for a piece of a file with the whole file.
  if (/\.(html|js|css|svg|json|txt|md)$/.test(file) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    const body = gzipSync(readFileSync(file));
    return res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', 'content-length': body.length }).end(body);
  }
  res.writeHead(200, { 'content-type': type, 'content-length': size });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`3D-FOMO is open at http://localhost:${port}`));
