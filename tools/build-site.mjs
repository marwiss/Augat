// Bygger den publicerbara webbplatsen i dist/: bara de filer som appen behöver i webbläsaren, plus
// licensfilerna. Verktygen, råkällorna och databasens säkerhetskopior och textexport tas inte med.
// dist/ kan laddas upp som den är till valfri statisk webbserver (eller GitHub Pages) och fungerar
// också uppackad lokalt: index.html öppnad direkt från disken använder den fristående varianten.
// Användning: node tools/build-site.mjs        (prova: node tools/serve.mjs 8000 dist)
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { MIME_TYPES, COMPRESSIBLE, SECURITY_HEADERS } from './lib/mime.mjs';
import { APP } from '../js/app-info.js';

// Det som publiceras (filer och kataloger relativt projektets rot).
const PUBLIC = [
  'index.html', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'robots.txt', 'LICENSE.md', 'LICENSE-CODE.txt',
  'icons', 'css', 'js', 'vendor', 'img', 'audio', 'standalone', APP.dbFile,
];
const GITHUB_PAGES_LIMIT = 1024 ** 3; // GitHub Pages tillåter högst 1 GB per webbplats

// Den fristående varianten (standalone/) byggs först, så att den motsvarar databasen.
await import('./build-standalone.mjs');

const dist = join(ROOT, 'dist');
rmSync(dist, { recursive: true, force: true });
for (const p of PUBLIC) {
  if (!existsSync(join(ROOT, p))) throw new Error(`${p} saknas`);
  mkdirSync(join(dist, p, '..'), { recursive: true });
  // Äldre genererade ljudfiler (*.tts.mp3) publiceras inte: talsyntesen görs i webbläsaren.
  cpSync(join(ROOT, p), join(dist, p), { recursive: true, filter: src => !/\.tts\.(mp3|ogg|wav)$/.test(src) });
}

// GitHub Pages: ingen Jekyll-behandling (filer och kataloger publiceras som de är).
writeFileSync(join(dist, '.nojekyll'), '');

// Apache: filtyper, komprimering och cachning. (Inställningar för nginx finns i docs/drift.md.)
writeFileSync(join(dist, '.htaccess'), [
  `# ${APP.name} – genererad av tools/build-site.mjs`,
  ...Object.entries(MIME_TYPES).map(([ext, type]) => `AddType ${type.split(';')[0]} ${ext}`),
  'AddDefaultCharset utf-8',
  '<IfModule mod_deflate.c>',
  `  AddOutputFilterByType DEFLATE ${[...new Set(COMPRESSIBLE.map(e => MIME_TYPES[e].split(';')[0]))].join(' ')}`,
  '</IfModule>',
  '<IfModule mod_headers.c>',
  '  # Appens kod och databas kontrolleras vid varje besök (servicearbetaren sköter offlinecachen).',
  '  <FilesMatch "\\.(html|js|css|webmanifest|sqlite)$">',
  '    Header set Cache-Control "no-cache"',
  '  </FilesMatch>',
  '  # Bilder, ljud och typsnitt ändras sällan.',
  '  <FilesMatch "\\.(jpg|png|svg|mp3|woff2|wasm|data)$">',
  '    Header set Cache-Control "public, max-age=604800"',
  '  </FilesMatch>',
  ...Object.entries(SECURITY_HEADERS).map(([k, v]) => `  Header set ${k} "${v}"`),
  '</IfModule>',
  '',
].join('\n'));

// Storlek per del, och varning om webbplatsen blir för stor för GitHub Pages.
const size = p => (statSync(p).isDirectory() ? readdirSync(p).reduce((a, f) => a + size(join(p, f)), 0) : statSync(p).size);
const mb = n => `${(n / 1048576).toFixed(0)} MB`;
const total = size(dist);
console.log(`Byggde dist/ (${mb(total)}): ${PUBLIC.map(p => `${p} ${mb(size(join(dist, p)))}`).filter(s => !s.endsWith(' 0 MB')).join(', ')}`);
if (total > GITHUB_PAGES_LIMIT) console.warn(`Varning: över ${mb(GITHUB_PAGES_LIMIT)}, gränsen för GitHub Pages.`);
