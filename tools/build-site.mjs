// Bygger den publicerbara webbplatsen i dist/: bara de filer som appen behöver i webbläsaren, plus
// licensfilerna. Verktygen, råkällorna och databasens säkerhetskopior och textexport tas inte med.
// dist/ kan laddas upp som den är till valfri statisk webbserver och fungerar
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
const SIZE_LIMIT = 250 * 1024 ** 2; // t.ex. Azure Static Web Apps (gratisnivån) tillåter högst 250 MB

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

// Azure Static Web Apps: samma filtyper, säkerhetshuvuden och cachning som .htaccess ger Apache.
writeFileSync(join(dist, 'staticwebapp.config.json'), JSON.stringify({
  routes: ['img', 'audio', 'icons'].map(d => ({ route: `/${d}/*`, headers: { 'Cache-Control': 'public, max-age=604800' } })),
  globalHeaders: { 'Cache-Control': 'no-cache', ...SECURITY_HEADERS },
  mimeTypes: Object.fromEntries(Object.entries(MIME_TYPES).map(([ext, type]) => [ext, type.split(';')[0]])),
}, null, 2));

// Storlek per del, och varning om webbplatsen blir för stor för ett vanligt statiskt webbhotell.
const size = p => (statSync(p).isDirectory() ? readdirSync(p).reduce((a, f) => a + size(join(p, f)), 0) : statSync(p).size);
const mb = n => `${(n / 1048576).toFixed(0)} MB`;
const total = size(dist);
console.log(`Byggde dist/ (${mb(total)}): ${PUBLIC.map(p => `${p} ${mb(size(join(dist, p)))}`).filter(s => !s.endsWith(' 0 MB')).join(', ')}`);
if (total > SIZE_LIMIT) console.warn(`Varning: över ${mb(SIZE_LIMIT)}, gränsen för många statiska webbhotell (t.ex. Azure Static Web Apps gratisnivå).`);
