# Ändringslogg

Versionsnumren följer [semantisk versionshantering](https://semver.org/lang/sv/). Versionen står i `package.json` och `js/app-info.js`.

## 1.1.2 – tydligare temamarkering

- När man markerar ett tema i en dikts översikt visas de berörda strofernas nummer direkt under temaknapparna. Efter en knapp sekund rullar sidan till den första markerade strofen, om man inte själv har börjat scrolla.
- Markerade strofer framhävs med färgad bakgrund, kant och en kort glöd. Övriga strofer och avsnitt utan träffar tonas ned.
- En fast ruta nere till höger bläddrar mellan de markerade stroferna och tar bort markeringen.
- Automatisk publicering: en systemd-timer på servern hämtar varje ny release från GitHub och lägger ut den (`tools/server/`, se `docs/drift.md`).

## 1.1.1 – alla strofer har bild

- Völuspá 34, 54 och 65, som saknas i Codex Regius, visas ur Hauksbók (AM 544 4to). Därmed har alla strofer i biblioteket en manuskriptbild.

## 1.1.0 – färgfoton av handskrifterna

- Manuskriptbilderna är nu färgfoton från handrit.is (Stofnun Árna Magnússonar í íslenskum fræðum) i stället för faksimilet från 1891. Institutet har meddelat att bilderna är fria för alla att använda och återpublicera. Strofmarkeringen följer varje blads egen textyta.
- Sigrdrífumál 30–37, som saknas i Codex Regius, visas ur pappershandskriften AM 738 4to från 1680. Bildlagrets rubrik anger vilken handskrift bilden kommer från.
- Inställningar för Azure Static Web Apps skrivs av `build-site.mjs` (ännu inte provade på Azure).
- GitHub-arbetsflödena använder versioner av tilläggen som körs på Node 24.

## 1.0.0 – första publicerade versionen

**Innehåll**
- Sju eddadikter:
  - Völuspá, Hávamál, Vafþrúðnismál, Grímnismál, Lokasenna, Þrymskviða och Sigrdrífumál.
  - Sigrdrífumál är fullständig: efter luckan i Codex Regius följer texten de senare pappershandskrifterna.
- Lager per strof:
  - manuskriptbild och diplomatarisk text;
  - normaliserad fornisländska (Finnur Jónsson 1932), runor, uttal, versmått och modern isländska;
  - ord för ord, bokstavlig betydelse, rad för rad, förklaring och textkritik på svenska, danska, norska, engelska och färöiska;
  - klassiska översättningar;
  - rekonstruerade historiska språkformer.
- Talaren i dialogdikterna visas i strofvyn och länkar till registret.
- Ordbok med omkring 2 200 uppslagsord: släktord, sammansatta ord, homonymer, stavningsvarianter och Zoëgas artiklar.
  - Böjningstabell för alla böjliga ord (substantiv, namn, verb, adjektiv, pronomen, räkneord och artikel), med en exempelrad ur texterna för varje belagd form.
  - Lista över de 1 000 vanligaste orden.
- Register över personer och platser i alla sju dikterna, 202 teman, strofgrupper med beskrivningar, sökning och lärverktyg.
- Manuskriptbild och diplomatarisk text (efter faksimilutgåvan 1891) för alla strofer som finns i Codex Regius.

**Teknik**
- Appen heter **Augat** (fornnordiska 'ögat') och har en ny ikon: Odens öga på botten av Mimes brunn.
- All information ligger i databasen `db/augat.sqlite`, även gränssnittstexter, lagerförval och uttalsguide. Schemat ändras med migreringar (`tools/upgrade-db.mjs`).
- Nya verktyg:
  - `export-stanzas.mjs` och `import-stanzas.mjs`: strofer, glosor och lager som redigerbar text;
  - `build-site.mjs`: den publicerbara webbplatsen;
  - `serve.mjs`: utvecklingsserver;
  - `make-icons.mjs`: appens ikoner.
- Anpassad för mobiler och surfplattor:
  - kompakt sidhuvud med en meny som rullas i sidled;
  - tryckytor på minst 44 px och formulärfält som inte zoomar;
  - marginaler för skärmar med skåra;
  - svep mellan stroferna;
  - tooltip som öppnas med ett tryck;
  - manuskriptvisare och uttalsguide anpassade för smala skärmar;
  - sidhuvudet rullar med på liggande telefoner.
- Uppläsning utan lagrade ljudfiler: webbläsarens röst för språket om den finns, annars talsyntesen eSpeak NG som körs i webbläsaren (`vendor/espeak-ng/`, 2 MB). Karaoke följer de upplästa orden exakt. Inspelningar går fortfarande före. Webbplatsen krymper från omkring 600 MB till 89 MB.
- Strikt säkerhetspolicy (CSP) utan inlineskript.
- Licens: koden har PolyForm Strict 1.0.0 och appens eget innehåll CC BY-NC-ND 4.0. Bidrag lämnas med villkor som ger upphovsmannen rätt att licensiera dem (se `CONTRIBUTING.md`).
- GitHub-arbetsflöden för tester och releaser. Releasen innehåller hela webbplatsen som zip-fil, som fungerar direkt från disken.
- Webbläsardata flyttas automatiskt från de tidigare nycklarna (`havamal.*`, `auga.*`).
