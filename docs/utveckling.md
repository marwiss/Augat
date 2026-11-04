# Augat – utvecklarguide

Augat är en webbapp i ren JavaScript (inga ramverk, inget byggsteg för själva appen) för att läsa fornnordisk litteratur strof för strof i parallella lager. Appen är generisk: verken (Völuspá, Hávamál, Vafþrúðnismál, Grímnismál, Lokasenna, Þrymskviða, Sigrdrífumál) ligger i databasen, och fler dikter läggs till på samma sätt (se *Lägga till ett nytt verk*).

**Databasen är källan.** Allt innehåll – texter, glosor, ordbok, register, teman, källkatalog och gränssnittets texter – ligger i SQLite-databasen `db/augat.sqlite` och redigeras där. Det som kan räknas fram (ord-för-ord-lager, etymologiska och historiska lager, sökindex m.m.) räknas fram ur den. Webbläsaren läser samma databas med sql.js. Bara bilder och ljud ligger som filer; databasen har deras sökvägar.

Appens namn, version, kortnamn och databasens sökväg står på ett ställe: `js/app-info.js`.

## Starta

- **Via webbserver:** `node tools/serve.mjs` (port 8000, eller `node tools/serve.mjs 8765`). Servern skickar samma säkerhetshuvuden som produktionen (`tools/lib/mime.mjs`). Appen kan då installeras som PWA och fungerar offline genom servicearbetaren (`sw.js`).
- **Utan server:** öppna `index.html` direkt. Webbläsare blockerar ES-moduler och `fetch` från `file://`, så `js/boot.js` laddar då den fristående varianten: `standalone/app.js` (all kod i ett skript) och `standalone/data.js` (databasen och sql.js-WASM inbäddade). Den byggs av `tools/build-standalone.mjs`, som körs i slutet av `derive.mjs`.

## Databasen och verktygen

Kräver Node 24 eller senare (`node:sqlite` är inbyggt). Inga npm-paket behövs; `package.json` har genvägar (`npm run derive`, `npm test` …).

Tabellerna är av två slag (se kommentarerna i `tools/schema.sql`):
- **Källtabeller** – redigeras med verktygen nedan, med SQL eller med valfritt SQLite-program (t.ex. DB Browser for SQLite).
- **Härledda tabeller och rader** (märkta HÄRLEDD i schemat) – räknas fram av `derive.mjs` och skrivs över varje gång.

```sh
node tools/derive.mjs           # räkna fram allt härlett (+ standalone/) – kör efter varje ändring
node tools/upgrade-db.mjs       # för in nya schemamigreringar (tools/migrations/NNN-*.sql)
node tools/validate.mjs         # täckningsrapport per verk och lager
node tools/check-content.mjs    # kvalitetskontroll (se nedan)
node --test tools/test.mjs      # tester för moduler, databasens regler och innehåll
node tools/export-stanzas.mjs --work <verk> [--stanzas 1-10]   # strofer som redigerbar text (strofformatet)
node tools/import-stanzas.mjs <fil.txt> [--write]              # för in strofer, uppslagsord och lager
node tools/export-content.mjs   # alla källtabeller som läsbar SQL -> db/innehall.sql
node tools/import-content.mjs db/innehall.sql   # ny databas ur schema + export, därefter derive
node tools/fetch-sources.mjs    # källtexter -> sources/, manuskriptfoton -> sources/images/ och nedskalade till img/ (kräver ffmpeg; adresserna står i databasen)
node tools/fetch-historical.mjs # Wiktionary (kaikki.org), Söderwall och Rundata -> sources/
node tools/parse-sources.mjs [källa …]  # tolka källorna i sources/ -> stanza_text (omnumrerat efter source_map)
node tools/suggest-gloss.mjs --work <verk> --source <källa> [--write]  # glosförslag ur befintliga glosor
node tools/vendor-espeak.mjs <npm-paket>  # talsyntesen espeak-ng -> vendor/espeak-ng/ (bara de språk appen använder)
node tools/build-site.mjs       # den publicerbara webbplatsen -> dist/ (se docs/drift.md)
node tools/make-icons.mjs       # ikonerna i icons/ ur icon.svg (kräver Edge eller Chrome)
```

**Säkerhetskopior.** Varje verktyg som skriver i databasen sparar först en kopia i `db/backup/` (de 30 senaste behålls). `export-content.mjs` skriver källtabellerna som läsbar SQL (`db/innehall.sql`), som går att jämföra mellan versioner i git och läsa in igen med `import-content.mjs`.

**Schemaändringar.** En ändring av schemat görs på två ställen: som en migrering `tools/migrations/NNN-namn.sql` (NNN = den schemaversion migreringen leder till; `upgrade-db.mjs` kör dem som är nyare än `meta.schema_version`) och i `tools/schema.sql`, som beskriver hela schemat och används när databasen återskapas med `import-content.mjs`.

**Regler i databasen.** Främmande nycklar, unika index och triggrar hindrar fel som annars skulle smyga sig in:
- **Samma ord blir bara ett uppslagsord.** Uppslagsordets stavningsnyckel (`lemma.spelling_key`, en beräknad kolumn) slår ihop rena stavningsskillnader mellan utgåvorna:
  - *ǫ/ö/ø*, *ǫ́/á*, *ę/e*, *œ/ǿ/æ*;
  - *pt/ft*, som i *opt*/*oft*.

  Ett unikt index tillåter bara ett uppslagsord per nyckel och ordklass. Oregelbundna stavningsvarianter registreras i `lemma_variant`, och en variant kan inte samtidigt vara ett eget uppslagsord. Verktygen slår upp uppslagsord via nyckeln och variantregistret (`findLemma` i `tools/lib/content-db.mjs`).
- **Homonymer hålls isär.** Olika ord med samma huvudord och ordklass, som *marr* 'hav' och *marr* 'häst', har var sitt uppslagsord med namn (`sense`) och nummer (`homonym`, visas som *marr¹*, *marr²*). En trigger kräver att alla är märkta.
- **Omkväden** (`refrain`) är rader som återkommer ordagrant. Verktygen ändrar alla förekomster på en gång, och kontrollen larmar om förekomsterna skiljer sig.

## Struktur

```
index.html, sw.js, manifest.webmanifest, icon.svg, icons/
js/
  app-info.js                 appens namn, version, kortnamn och databasens sökväg
  boot.js                     startar appen (moduler via webbserver, fristående variant från disken)
  main.js  router.js  dom.js  start, hash-router, DOM-hjälpare
  db.js                       alla databasfrågor (vyerna skriver aldrig SQL)
  i18n.js                     t('nyckel'), plural, reservkedja; texterna kommer ur databasen (ui_text)
  storage.js                  webbläsarlagring under <kortnamn>.<namn>
  fold.js  runes.js  ipa.js   diakritikvikning, runtranskription, uttal (delas med tools/)
  match.js  grammar.js  meter.js  personal.js  recstore.js  zip.js  tsv.js
  views/  components/         vyer och komponenter
css/                          stilmallar
db/augat.sqlite               databasen (källan för allt innehåll)
db/innehall.sql               textexport av källtabellerna (export-content.mjs)
img/<manuskript>/             manuskriptfoton (färgfoton från handrit.is)
audio/<verk>/                 inspelningar per strof: <NNN>.<språk>.<lager>.mp3 (import-recordings.mjs)
audio/ord/                    inspelningar av enskilda ord
vendor/                       tredjepartsbibliotek och typsnitt med licensfiler (inga CDN-anrop)
tools/
  schema.sql  migrations/     schemat och migreringarna
  lib/content-db.mjs          öppna databasen, säkerhetskopior, stavningsnyckel, slå upp uppslagsord
  lib/content-formats.mjs     textformaten som verktygen läser (blockformat, strofformat)
  lib/parsers.mjs             tolkar för källornas HTML/wikitext
  lib/mime.mjs                filtyper och säkerhetshuvuden (serve.mjs, build-site.mjs)
  lib/historical.mjs  lib/reconstruct.mjs  lib/<språk>-inflect.mjs   historiska former och böjning
sources/                      nedladdade källor (råfiler, versionshanteras inte)
standalone/  dist/            genererade (versionshanteras inte)
```

Bokmärken, anteckningar, granskning och inspelningar sparas i användarens webbläsare tills de exporteras (se [integritet.md](integritet.md)).

### De viktigaste källtabellerna

| Tabell | Innehåll |
|---|---|
| `work`, `work_text`, `stanza_group`, `group_text`, `stanza` | verk, titlar, gruppindelning, strofer; `stanza.speaker_id` är talaren i dialogdikter (en post i registret) |
| `stanza_text` (`derived = 0`) | textlager per strof: utgåvor, översättningar, diplomatarisk text, bokstavlig betydelse, förklaring, rad för rad (`lines`: en rad per versrad, ”översättning ¦ förklaring”), textkritik … |
| `line`, `token`, `token_gloss` (sv, da, no, en) | versrader, ord med uppslagsord och böjning (`morph`, se `js/grammar.js`) och glosor; `stanza.gloss_status` anger glosornas status |
| `refrain` | omkväden (`line.refrain_id`, `line.refrain_line`) |
| `lemma`, `lemma_variant`, `lemma_part`, `lemma_part_note` | uppslagsord, stavningsvarianter, sammansatta ords delar |
| `lemma_cognate`, `lemma_gloss` | släktord per språk (även äldre släktord med †), färöiska och fornengelska glosor per uppslagsord |
| `paradigm`, `paradigm_form` | böjningsmönster för mönsterord |
| `entity`, `entity_text`, `entity_lemma` | registret och dess koppling till uppslagsord |
| `theme`, `theme_text`, `stanza_theme` | teman |
| `source`, `source_layer`, `source_map` | källkatalogen, lagren en källa ger, omnumrering till standardnumreringen |
| `manuscript`, `folio`, `folio_range` | manuskript, blad (foto) och vilka strofer som står på varje blad |
| `recording` | uppläsare för inspelningar |
| `ui_language`, `ui_text` | gränssnittets språk (namn, reservordning) och alla texter |
| `layer_preset`, `layer_preset_item`, `pronunciation_sound` | lagerväljarens förval och uttalsguidens ljud |

## Gränssnittets språk och texter

Alla texter i appen hämtas med `t('nyckel', { variabler })` ur tabellen `ui_text` (en rad per nyckel och språk). Platshållare:
- `{namn}` fylls i av `t()`, och `{app}` är appens namn.
- `{n|strof|strofer}` ger talet med rätt numerusform enligt språkets pluralregler (`Intl.PluralRules`).

Enkel markering fungerar: `*kursiv*`, `` `kod` `` och `[länk](#/adress)`. Saknas en nyckel på ett språk visas den på svenska, och `check-content.mjs` listar de nycklar som saknas.

Så lägger du till ett gränssnittsspråk:
1. Lägg till språket i `ui_language`, med eget namn och reservordning för innehåll som saknas.
2. Lägg till raderna i `ui_text`.
3. Lägg till innehållstexter (verk, grupper, teman, register) som rader med språkkoden i `work_text`, `group_text`, `theme_text` och `entity_text`.

`js/main.js` innehåller bara de få texter som behövs innan databasen har laddats.

## Lägga till ett nytt verk

Völuspá är ett bra exempel att jämföra med (`SELECT * FROM … WHERE work_id = 'voluspa'`).

1. **Verket.** `node tools/add-work.mjs <id> --stanzas <antal> --title "<titel>" [--meter fornyrðislag]` lägger upp verket, titeln, ett avsnitt och stroferna. Versmåttet skrivs som `standard;strofer:versmått`, t.ex. `ljóðaháttr;5:fornyrðislag`. Lägg sedan till titlar på fler språk (`work_text`), gruppindelningen (`stanza_group`, `group_text`) och talarna i dialogdikter (`stanza.speaker_id`).
2. **Källorna.** Lägg till dem i `source` (med `work_id`, `file`, `url`, `parser` och ett kort namn `short`) och ange vilka lager de ger i `source_layer`.
   - Har en utgåva en annan strofordning anges den i `source_map` (källans nummer → standardnummer, NULL = hoppas över; flera källstrofer kan slås ihop), eller med `align_with` (automatisk parning mot en text på samma språk).
   - Kör `fetch-sources.mjs` och `parse-sources.mjs`. Tolkarna i `tools/lib/parsers.mjs` känner igen talarrader (”Óðinn kvað:”, ”Oden sade:”, ”Othin spake:”) och tar bort dem ur versen.
3. **Bladen.** Lägg till verkets strofintervall på bladen i `folio_range`. Delar flera verk ett blad fördelas ytan efter textmängd.
4. **Glosor och lager.** Skriv en fil i strofformatet (se nedan) och för in den med `import-stanzas.mjs`.
   - Utgå gärna från `suggest-gloss.mjs`, som skriver ut förslag i samma format ur de glosor som redan finns.
   - `export-stanzas.mjs` visar hur befintliga strofer ser ut.
   - Nya uppslagsord behöver släktord för `sv da no en fo` och glosor för `fo` och `en-old`. Både importen och `check-content.mjs` säger till om något saknas.
5. **Kör** `derive.mjs` och `check-content.mjs`. Ljud behövs inte: texterna läses upp i webbläsaren.

### Strofformatet

Formatet beskrivs i detalj i `tools/lib/content-formats.mjs`. Filen är bara indata: innehållet finns i databasen när den är införd, och `export-stanzas.mjs` kan alltid skriva ut det igen.

```
@work thrymskvida
@lemma Þrymr.pn
cog sv Trym | namn
cog da Trym | navn
cog no Trym | namn
cog en Thrym | name
cog fo Trymur
gloss fo Trymur
gloss en-old Þrym

§ 6
= Þrymr sat á haugi,
sv Trym satt på högen
da Trym sad på højen
no Trym satt på haugen
en Thrym sat on the_mound
lem Þrymr.pn sitja.v á.prep haugr.n
mor m.sg.nom pret.ind.3sg - m.sg.dat
[sv literal] Þrymr satt på gravhögen, tursarnas herre …
[sv lines]
Trym satt på högen, ¦ *haugr* = *hög*, gravhög.
…
[non dipl facs1891]
Þrymr ſat a hꜹgi …
```

En strof med versrader ersätter strofens alla versrader och ord. Ett textlager `[språk lager]` ersätter samma lager från samma källa (standard `ai`; en annan källa skrivs som `[non dipl facs1891]`). Utan `--write` kontrolleras filen bara mot databasen: uppslagsord, böjningskoder, lager och antal ord per rad.

### Samordning mellan verken

Glosor, uppslagsord och ordbok är gemensamma för alla verk, så samma ord ska inte glossas eller beskrivas på nytt för varje dikt.
- **Glosförslag.** `suggest-gloss.mjs` förifyller varje ord som redan finns i något verk med dess vanligaste uppslagsord, böjning och glosor. Föregående ord väger in, så *er* efter *hvat* blir 'är'. `--eval <verk>` visar hur träffsäker metoden är.
- **Kvalitetskontroll.** `check-content.mjs` listar bland annat:
  - uppslagsord som troligen är samma ord med två stavningar;
  - innehållsord som glossas olika trots samma form och böjning;
  - omkväden som skiljer sig;
  - homonymer utan syskon;
  - saknade ordboksrader och gränssnittstexter;
  - ogranskade glosförslag.

**Numrering.** Standardnumreringen är Bugges (Brate 1913 följer den). Avvikelser per verk:
- **Völuspá:** Finnur Jónsson saknar strof 34 och 54. Strof 34, 54 och 65 finns bara i Hauksbók.
- **Þrymskviða:** Finnur Jónsson och Olaf Hansen delar strof 19 och 24.
- **Sigrdrífumál:** Finnur Jónsson saknar strof 1 och ordnar 2–4 annorlunda. Bellows följer Neckel. Strof 29,3–37 finns bara i pappershandskrifter (luckan i Codex Regius) och har därför ingen diplomatarisk text och inget blad.
- **Grímnismál:** Olaf Hansens översättning är förkortad.

Kartorna står i `source_map`.

## Historiska språkformer

Lagren räknas fram av `tools/lib/historical.mjs` (via `derive.mjs`) ur glosornas ord, uppslagsord och böjningsanalys. För varje ord används en belagd form om det finns någon, annars kända ljud- och stavningsregler.

| Lager | Källa för belagda ord | Regler |
|---|---|---|
| Fornsvenska | Wiktionary och Söderwalls ordbok | monoftongering, -er, þ, gh … |
| Forndanska | Wiktionary | försvagade ändelser, lenition |
| Runsvenska | Rundata: ordpar normaliserade både till runsvenska och fornvästnordiska | æi/øy/au, inget u-omljud, ʀ |
| Forngutniska | Wiktionary (få belägg) | ai, oy, iau, þ |
| Urnordiska | Wiktionary: urnordiskt eller urgermanskt ursprung | urnordiska ändelser |

Rundatas villkor: databasen ska anges vid namn med länk, och Uppsala runforum vill bli underrättade när den används i egna tillämpningar.

Kalkars ordbog (1881–1918) är i public domain, men DSL:s digitalisering på ordnet.dk används inte, eftersom villkoren för systematisk användning är oklara.

## Granskning och inspelning

Båda fungerar utan server och utan konto. Allt sparas i granskarens eller uppläsarens webbläsare tills det exporteras som en fil, som skickas till projektet.

**Granskning** (`#/granska`):
1. Granskaren väljer språk och lager och godkänner (✓) eller föreslår ändringar (✎) strof för strof.
2. Granskningen exporteras som TSV.
3. Projektet för in den:
   ```sh
   node tools/apply-review.mjs granskning-Namn.tsv          # visar vad som skulle ändras
   node tools/apply-review.mjs granskning-Namn.tsv --write  # för in ändringarna
   node tools/derive.mjs
   ```

**Inspelning** (`#/spela-in`):
1. Uppläsaren läser in strof för strof.
2. Inspelningarna exporteras som zip.
3. Projektet för in dem:
   ```sh
   node tools/import-recordings.mjs inspelningar-Namn.zip   # kräver ffmpeg
   node tools/derive.mjs
   ```
4. En inspelning går före talsyntesen och visas som ”inläst av …”.

## Manuskriptbilder

Bilderna i `img/` är färgfoton av handskrifterna från handrit.is, nedskalade till 3000 bildpunkter på längsta sidan. Enligt besked från Stofnun Árna Magnússonar í íslenskum fræðum (3 november 2026, svar på en fråga till handrit@handrit.is) är bilderna på handrit.is fria för alla att använda och återpublicera.

Katalogsidorna på handrit.is skyddas mot automatisk trafik (Cloudflare Turnstile). Bildernas adresser står i institutets öppna katalogdata ([Handrit/Manuscripts](https://github.com/Handrit/Manuscripts), elementet `<facsimile>` i TEI-posten). `fetch-sources.mjs` hämtar dem från bildservern `myndir.handrit.is` med 30 sekunders mellanrum. `folio.photo` är bildens nummer (`<surface n="…">`, där försättsbladen `-FFl` inte används).

Fotona är olika beskurna, så `folio.text_x`, `text_y`, `text_w` och `text_h` anger textytan per blad. Byts bilderna måste textytorna mätas om. `derive.mjs` fördelar sedan stroferna över textytan.

Den diplomatariska avläsningen gjordes efter faksimilutgåvan 1891 (källan `facs1891`, public domain, archive.org). Appen visade tidigare den utgåvans bilder.

Strofer som saknas i Codex Regius kan visas ur en annan handskrift. Lägg då till handskriften i `manuscript` (med egen rad i `source`) och sidorna i `folio`, och ange strofens sida och läge i `stanza_page` (`y0` och `y1` är andel av bildens höjd). En strof över två sidor får två rader. Sigrdrífumál 30–37 visas så ur AM 738 4to och Völuspá 34, 54 och 65 ur Hauksbók (AM 544 4to).
