// Enkel statisk webbserver för utveckling (inga beroenden).
// Användning: node tools/serve.mjs [port] [katalog]   → http://localhost:8000
//   Utan katalog serveras projektets rot (allt, även verktygen – bara för utveckling).
//   Med katalogen dist provas den byggda webbplatsen (node tools/build-site.mjs).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, resolve } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { MIME_TYPES, SECURITY_HEADERS } from './lib/mime.mjs';
import { APP } from '../js/app-info.js';

const port = Number(process.argv[2]) || 8000;
const base = resolve(ROOT, process.argv[3] ?? '.');

createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(base, path));
    if (!file.startsWith(base)) throw Object.assign(new Error('forbidden'), { code: 'EACCES' });
    const info = await stat(file);
    if (!info.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOENT' });
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-cache',
      ...SECURITY_HEADERS,
    });
    res.end(await readFile(file));
  } catch (e) {
    res.writeHead(e.code === 'EACCES' ? 403 : 404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Hittades inte');
  }
}).listen(port, () => console.log(`${APP.name}: http://localhost:${port}${base === ROOT ? '' : ` (${base})`}`));
