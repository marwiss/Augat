// Filtyper och säkerhetshuvuden som appens filer serveras med. Används av utvecklingsservern (serve.mjs)
// och av build-site.mjs, som skriver dem i Apache-konfigurationen (.htaccess) för produktionsservern
// (docs/drift.md visar motsvarande inställningar för nginx).
export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
  '.sqlite': 'application/vnd.sqlite3',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

// Komprimerbara typer (gzip/brotli på servern): databasen krymper till ungefär en tredjedel.
export const COMPRESSIBLE = ['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.wasm', '.data', '.sqlite', '.txt', '.md'];

// Säkerhetshuvuden för alla svar. Appen hämtar allt från den egna webbplatsen; WebAssembly (sql.js)
// kräver 'wasm-unsafe-eval', inspelningarna spelas upp från blob:-adresser och stilar sätts från skript.
// Länkar till andra webbplatser (källor, handrit.is) öppnas i nya flikar och påverkas inte.
export const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
};
