# Bidra till Augat

Tack för att du vill hjälpa till! Mycket av innehållet är AI-utkast som behöver granskas av människor, så särskilt språkkunniga bidrag är välkomna.

## Granska översättningar och förklaringar

Det enklaste sättet att bidra kräver varken konto eller programmering:
1. Öppna *Lär dig → Granska AI-utkasten* i appen.
2. Ange ditt namn, välj språk (svenska, danska, norska, engelska, isländska eller färöiska) och lager.
3. Godkänn (✓) eller föreslå en ändring (✎) strof för strof.
4. Exportera granskningen som TSV och skicka den, t.ex. i ett ärende (*issue*) på GitHub.

Isländska och färöiska texter behöver särskilt granskas av modersmålstalare.

## Läsa in strofer

Under *Lär dig → Spela in uppläsning* kan du läsa in strofer på fornisländska eller på något av de moderna språken. Exportera inspelningarna som zip och skicka dem till projektet. Inspelningarna publiceras under CC BY-NC-SA 4.0 med ditt namn som uppläsare.

## Rätta innehåll direkt

Allt innehåll ligger i databasen `db/augat.sqlite`. Så här ändrar du det (se [docs/utveckling.md](docs/utveckling.md)):
1. Skriv ut strofer som text och redigera dem:
   ```sh
   node tools/export-stanzas.mjs --work lokasenna --stanzas 10-12 > rättelse.txt
   ```
2. Kontrollera ändringarna:
   ```sh
   node tools/import-stanzas.mjs rättelse.txt
   ```
3. För in dem och räkna fram det härledda:
   ```sh
   node tools/import-stanzas.mjs rättelse.txt --write
   node tools/derive.mjs
   ```
4. Kör `node tools/check-content.mjs` och `node --test tools/test.mjs`.
5. Kör `node tools/export-content.mjs` och skicka en pull request där `db/innehall.sql` visar ändringen som läsbar text.

## Kod

- Ren JavaScript utan ramverk och utan npm-beroenden. Verktygen använder bara Nodes inbyggda moduler (Node 24+).
- Inga anrop till andra webbplatser. Tredjepartsbibliotek läggs i `vendor/` med licensfil.
- Vyerna skriver aldrig SQL; alla frågor finns i `js/db.js`.
- Gränssnittstexter läggs i tabellen `ui_text` på alla sex språk. `check-content.mjs` visar vad som saknas.
- Schemaändringar görs som en migrering i `tools/migrations/` och i `tools/schema.sql`.
- Kör testerna innan du skickar en pull request.

## Licens för bidrag

Genom att bidra godkänner du att ditt bidrag licensieras som resten av projektet: koden under PolyForm Noncommercial 1.0.0 och innehållet under CC BY-NC-SA 4.0 (se [LICENSE.md](LICENSE.md)).

---

**In English.** The easiest way to help is to review the AI drafts in the app (*Lär dig → Granska AI-utkasten*) and send the exported TSV file, for example in a GitHub issue. Native speakers of Icelandic and Faroese are especially welcome. Content can also be edited as text with `tools/export-stanzas.mjs` / `tools/import-stanzas.mjs`; see [docs/utveckling.md](docs/utveckling.md).
