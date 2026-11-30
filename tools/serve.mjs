// Share the design options with teammates on the same network.
//
//   node tools/serve.mjs            → http://<this PC's address>:8080/
//   node tools/serve.mjs 9000       → another port
//
// Serves the start page (index.html), the page designs (CCM/pages/) and the
// shared design files (design-system/). Nothing else in the project folder is
// reachable. PREVIEW ONLY: it runs while this window is open; press Ctrl+C to
// stop it. Windows may ask once to allow Node.js through the firewall: allow it
// on Private networks only.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2]) || 8080;
const HOST = process.env.HOST || '0.0.0.0'; // HOST=127.0.0.1 → this PC only
const ALLOWED = ['index.html', 'CCM/pages/', 'design-system/'];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
};

const server = http.createServer(async (req, res) => {
  try {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(ROOT, rel);
    const inside = path.relative(ROOT, file).split(path.sep).join('/');
    if (inside.startsWith('..') || !ALLOWED.some((a) => inside === a || inside.startsWith(a))) throw Object.assign(new Error(), { code: 404 });
    if ((await stat(file)).isDirectory()) throw Object.assign(new Error(), { code: 404 });
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});

server.listen(PORT, HOST, () => {
  const lan = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
  console.log('Sharing the CCM design options. Keep this window open; press Ctrl+C to stop.\n');
  console.log(`  On this PC:     http://localhost:${PORT}/`);
  for (const ip of lan) console.log(`  For teammates:  http://${ip}:${PORT}/`);
  console.log('\nTeammates must be on the same network (for example the KFUPM network or VPN).');
});
