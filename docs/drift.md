# Augat – drift och publicering

Augat är en statisk webbplats: HTML, JavaScript, CSS, en SQLite-databas, bilder och ljud. Den behöver ingen serverkod, ingen databasserver och inga externa tjänster, och den fungerar på vilken statisk webbserver som helst.

## Bygga webbplatsen

```sh
node --test tools/test.mjs        # kontrollera först
node tools/build-site.mjs         # -> dist/
node tools/serve.mjs 8000 dist    # prova den byggda webbplatsen lokalt
```

`dist/` innehåller bara det som webbläsaren behöver, plus licensfilerna. Verktygen, råkällorna (`sources/`), säkerhetskopiorna och textexporten tas inte med. Dessutom skrivs:
- `.htaccess`, för Apache: filtyper, komprimering, cachning och säkerhetshuvuden;
- `staticwebapp.config.json`, för Azure Static Web Apps: filtyper, cachning och säkerhetshuvuden.

Webbplatsen fungerar i en underkatalog (t.ex. `https://exempel.se/augat/`), eftersom alla adresser är relativa. Uppackad på en dator fungerar den också direkt från disken (`index.html`).

## GitHub

GitHub används för att förvara källkoden, för samarbete (ärenden och pull requests) och för nedladdning. Webbplatsen publiceras inte där, utan på en egen server (se nedan).

Förrådet har två arbetsflöden i `.github/workflows/`:

| Arbetsflöde | När | Vad |
|---|---|---|
| `ci.yml` | varje push och pull request | tester, täckningsrapport, bygge av webbplatsen |
| `release.yml` | versionstagg `v*` | bygger och lägger `augat-<version>.zip` i en GitHub-release |

**Nedladdning:** zip-filen i en release innehåller hela den byggda webbplatsen. Packa upp den och öppna `index.html` direkt i webbläsaren, så fungerar appen utan server och utan nät. Uppläsning med eSpeak NG kräver en webbserver (t.ex. `node tools/serve.mjs`); från disken används bara webbläsarens egna röster.

**Storlek:** talsyntesen görs i webbläsaren, så bara inspelningar lagras som ljudfiler. Webbplatsen är därför liten (under 100 MB). `build-site.mjs` varnar om dist/ blir större än 250 MB, som är gränsen för t.ex. gratisnivån av Azure Static Web Apps.

**Versioner:** höj `version` i både `package.json` och `js/app-info.js` (testerna kontrollerar att de stämmer). Höj `CACHE` i `sw.js` när appens filer ändras, så att installerade appar hämtar den nya versionen. Tagga sedan, t.ex. `git tag v1.1.0 && git push --tags`.

## Azure Static Web Apps

Webbplatsen ska så småningom ligga på Azure. `build-site.mjs` skriver redan inställningarna (`dist/staticwebapp.config.json`), men de är ännu inte provade på Azure, så kontrollera säkerhetshuvuden och filtyper efter den första publiceringen.

1. Skapa en Static Web App i Azure-portalen. Gratisnivån räcker: den tillåter 250 MB och webbplatsen är ungefär 115 MB.
2. Kör `node tools/build-site.mjs`.
3. Ladda upp `dist/` med distributionsnyckeln från portalen:
   ```sh
   npx @azure/static-web-apps-cli deploy dist --env production --deployment-token <nyckel>
   ```
   Nyckeln är hemlig och ska inte checkas in.

## Egen server

### Automatisk publicering från GitHub

Servern kan själv hämta varje ny release. Då är en publicering detsamma som en release: pusha taggen `vX.Y.Z`, så bygger GitHub zip-filen och servern lägger ut den inom ungefär tio minuter. Servern behöver bara kunna nå GitHub över HTTPS. Inga nycklar eller lösenord behövs, eftersom förrådet är publikt, och ingen utifrån behöver kunna logga in på servern.

Filerna ligger i `tools/server/`:

| Fil | Vad |
|---|---|
| `augat-update.sh` | frågar GitHub efter den senaste releasen, packar upp den och byter webbplatsen |
| `augat-update.service`, `augat-update.timer` | systemd kör skriptet var tionde minut som användaren `augat` |
| `install.sh` | installerar allt ovan |

Katalogerna på servern:
- `/var/www/augat/releases/vX.Y.Z/`: en uppackad version per release. De tre senaste sparas.
- `/var/www/augat/current`: en länk till den version som visas. Länken byts i ett enda steg, så besökarna ser aldrig en halvt uppackad webbplats.

Skriptet kontrollerar zip-filens kontrollsumma mot den som GitHub anger, och att `index.html`, `sw.js` och `db/augat.sqlite` finns, innan webbplatsen byts.

**Installation** (en gång, på servern):
1. Kopiera `tools/server/` till servern och kör `sudo sh install.sh` i den katalogen. Skriptet hämtar den senaste releasen direkt.
2. Peka webbplatsens rot på `/var/www/augat/current`:
   - nginx: `root /var/www/augat/current;` (nginx följer länkar som standard);
   - Apache: `DocumentRoot /var/www/augat/current` med `Options FollowSymLinks` och `AllowOverride FileInfo Indexes` för `/var/www/augat`.
3. Ladda om webbservern (`sudo systemctl reload nginx` eller `apache2`).

**Drift:**
- Senaste körningarna: `journalctl -u augat-update.service -n 20`.
- Hämta direkt i stället för att vänta: `sudo systemctl start augat-update.service`.
- Gå tillbaka till en äldre version: `cd /var/www/augat && sudo -u augat ln -sfn releases/v1.1.1 current.new && sudo -u augat mv -T current.new current`. Nästa körning byter tillbaka till den senaste releasen, så stoppa timern först (`sudo systemctl stop augat-update.timer`) om den äldre versionen ska ligga kvar.
- Bara fullständiga releaser räknas. Utkast och förhandsversioner (pre-release) på GitHub publiceras inte.

### Filtyper, cachning och säkerhet

Det enda som krävs är att filerna serveras med rätt filtyper. Följande rekommenderas också:
- **Filtyper:** `.wasm` som `application/wasm`, `.sqlite` som `application/vnd.sqlite3`, `.webmanifest` som `application/manifest+json`, `.mjs`/`.js` som `text/javascript`.
- **Komprimering:** gzip eller brotli för `html js css svg wasm sqlite`. Databasen krymper till ungefär en tredjedel.
- **Cachning:** `no-cache` för `html js css webmanifest sqlite`, så att webbläsaren kontrollerar om det finns en ny version. Servicearbetaren sköter offlinecachen. Bilder, ljud och typsnitt kan cachas längre.
- **Säkerhetshuvuden:** se nedan. De står i `tools/lib/mime.mjs` och används av både `serve.mjs` och `.htaccess`.
- **HTTPS:** krävs för servicearbetaren (offline, installation) och för mikrofonen i inspelningsläget, utom på `localhost`.

### Apache

`dist/.htaccess` innehåller allt ovan. Den kräver `mod_mime`, `mod_deflate` och `mod_headers` samt `AllowOverride FileInfo Indexes` (eller `All`) för katalogen.

### nginx

```nginx
server {
    listen 443 ssl http2;
    server_name augat.example.org;
    root /var/www/augat;          # innehållet i dist/
    index index.html;
    charset utf-8;

    types {
        application/wasm               wasm;
        application/vnd.sqlite3        sqlite;
        application/manifest+json      webmanifest;
        text/javascript                js mjs;
    }
    include /etc/nginx/mime.types;  # övriga typer

    gzip on;
    gzip_types text/css text/javascript application/wasm application/vnd.sqlite3
               application/manifest+json image/svg+xml text/plain;

    location ~* \.(html|js|css|webmanifest|sqlite)$ {
        add_header Cache-Control "no-cache" always;
        include /etc/nginx/snippets/augat-security.conf;
    }
    location ~* \.(jpg|png|svg|mp3|woff2|wasm)$ {
        add_header Cache-Control "public, max-age=604800" always;
        include /etc/nginx/snippets/augat-security.conf;
    }
    location / {
        try_files $uri $uri/ =404;
        include /etc/nginx/snippets/augat-security.conf;
    }
}
```

`/etc/nginx/snippets/augat-security.conf` (i nginx ärvs `add_header` inte in i block som har egna `add_header`, därför en gemensam fil):

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
add_header Permissions-Policy "camera=(), geolocation=(), microphone=(self)" always;
```

### Säkerhetshuvudena

- **Content-Security-Policy** tillåter bara resurser från den egna webbplatsen.
  - `'wasm-unsafe-eval'` behövs för sql.js (SQLite som WebAssembly).
  - `blob:` behövs för att spela upp inspelningar.
  - `'unsafe-inline'` för stilar behövs eftersom vyerna sätter positioner och storlekar från skript.
  - Inga skript körs inline (startskriptet ligger i `js/boot.js`).
- **Permissions-Policy** tillåter mikrofonen bara för den egna webbplatsen (inspelningsläget) och stänger av kamera och position.
- **Referrer-Policy** `no-referrer`: länkar till källorna skickar inte med vilken sida man kom från.

## Storlek

| Del | Ungefärlig storlek |
|---|---|
| Databasen (`db/augat.sqlite`) | 15–25 MB (komprimerad ca en tredjedel) |
| Fristående variant (`standalone/`) | ungefär som databasen |
| Manuskriptfoton (`img/`) | ca 50 MB (ca 1,6 MB per blad) |
| Talsyntes (`vendor/espeak-ng/`) | 2 MB, plus 5,5 MB färöisk ordlista som hämtas vid behov |
| Inspelningar (`audio/`) | efter antal inspelningar, ca 50 kB per strof |

Databasen laddas ned i sin helhet vid första besöket och sparas sedan för offlinebruk. Talsyntesen och inspelningarna hämtas först när något spelas upp.

## Uppdatera innehållet på servern

1. Ändra i databasen med verktygen (se [utveckling.md](utveckling.md)).
2. Kör `node tools/derive.mjs` och testerna.
3. Höj versionen, gör commit och pusha `main` och taggen `vX.Y.Z`. Med den automatiska publiceringen (se ovan) hämtar servern den nya releasen själv.
4. Utan automatisk publicering: kör `node tools/build-site.mjs` och ladda upp dist/ till servern.

Användarnas egna data (bokmärken, anteckningar, granskning, inspelningar) ligger i deras webbläsare och påverkas inte.
