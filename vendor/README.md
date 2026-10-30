# Tredjepartsbibliotek

Allt som appen behöver från tredje part ligger här, så att den fungerar utan nätverksanrop till CDN:er.
Varje mapp innehåller originalets licensfil.

| Mapp | Namn | Version | Källa | Licens |
|---|---|---|---|---|
| `sql.js/` | sql.js (SQLite kompilerat till WebAssembly) | 1.14.2 | https://cdn.jsdelivr.net/npm/sql.js@1.14.2/dist/ | MIT (`LICENSE`) |
| `junicode/` | Junicode (medeltida tecken, MUFI) | 2.226 | https://github.com/psb1558/Junicode-font/releases/tag/v2.226 | SIL OFL 1.1 (`OFL.txt`) |
| `noto-serif/` | Noto Serif (latin, latin-ext; 400/700/400 kursiv) | @fontsource/noto-serif 5.3.0 | https://cdn.jsdelivr.net/npm/@fontsource/noto-serif@5.3.0/ | SIL OFL 1.1 (`LICENSE`) |
| `espeak-ng/` | eSpeak NG, talsyntes (Emscripten-port av Echogarden; bara isländska, svenska, norska, danska, färöiska och engelska) | @echogarden/espeak-ng-emscripten 0.3.5 | https://www.npmjs.com/package/@echogarden/espeak-ng-emscripten | GPL 3.0 (`COPYING`), se `espeak-ng/README.md` |
| `noto-sans-runic/` | Noto Sans Runic | @fontsource/noto-sans-runic 5.3.0 | https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-runic@5.3.0/ | SIL OFL 1.1 (`LICENSE`) |

Obs: sql.js-builden saknar FTS5, därför använder databasen FTS4 för fulltextsökning.
