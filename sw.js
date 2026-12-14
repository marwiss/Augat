// Service worker: gör appen läsbar offline och installerbar som PWA.
// Strategi:
//   - Databasen och appens kod (html, js, css, manifest) hämtas från nätet först, så att en ny version
//     syns direkt vid omladdning; cachen används bara när nätet saknas.
//   - Bilder, ljud och typsnitt tas från cachen först och uppdateras i bakgrunden.
// Ett klassiskt skript (inte en ES-modul), därför står appens kortnamn och databasens sökväg här i stället
// för att importeras från js/app-info.js. Testerna (tools/test.mjs) kontrollerar att de stämmer, och att
// SHELL innehåller alla moduler och stilmallar. Höj versionsnumret i CACHE när SHELL ändras.
const CACHE = 'augat-v26';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icons/favicon-32.png', 'icons/apple-touch-icon.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'css/fonts.css', 'css/base.css', 'css/layout.css', 'css/stanza.css',
  'js/boot.js', 'js/main.js', 'js/app-info.js', 'js/storage.js', 'js/db.js', 'js/router.js', 'js/dom.js', 'js/state.js', 'js/fold.js',
  'js/runes.js', 'js/ipa.js', 'js/i18n.js', 'js/match.js', 'js/meter.js', 'js/grammar.js', 'js/personal.js',
  'js/recstore.js', 'js/zip.js', 'js/tsv.js', 'js/tts.js', 'js/espeak.js', 'js/espeak-worker.js',
  'js/views/common.js', 'js/views/library.js', 'js/views/overview.js', 'js/views/stanza.js',
  'js/views/search.js', 'js/views/lexicon.js', 'js/views/sources.js', 'js/views/themes.js',
  'js/views/learn.js', 'js/views/not-found.js', 'js/views/register.js', 'js/views/review.js',
  'js/views/review-layer.js', 'js/views/record.js',
  'js/components/layer-picker.js', 'js/components/manuscript-viewer.js', 'js/components/speech.js',
  'js/components/word-tooltip.js', 'js/components/paradigm-table.js', 'js/components/cognate.js',
  'vendor/sql.js/sql-wasm.js', 'vendor/sql.js/sql-wasm.wasm', 'vendor/espeak-ng/espeak-ng.js', 'vendor/espeak-ng/espeak-ng.data',
  'db/augat.sqlite',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

// Gamla cacheversioner tas bort när en ny service worker tar över.
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Svar från nätet sparas i cachen (om det lyckades).
const remember = (cache, request) =>
  fetch(request).then(res => {
    if (res.ok) cache.put(request, res.clone());
    return res;
  });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const code = /\.(sqlite|js|css|html|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      if (code) return remember(cache, e.request).catch(() => cache.match(e.request, { ignoreSearch: true }));
      const cached = await cache.match(e.request, { ignoreSearch: true });
      const fresh = remember(cache, e.request).catch(() => cached);
      return cached ?? fresh;
    }),
  );
});
