# Licens för Augat

Augat får användas, kopieras, ändras och delas fritt för **icke-kommersiella ändamål**, till exempel studier, undervisning, forskning och privat bruk. Kommersiell användning är inte tillåten utan särskilt tillstånd.

Appen innehåller också material från andra källor. Det materialet behåller sina egna licenser, se avsnitt 3.

## 1. Programkod

Gäller `index.html`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `icons/`, `css/`, `js/`, `tools/`, `.github/` och den genererade `standalone/app.js`.

Licens: **PolyForm Noncommercial License 1.0.0**. Hela texten finns i [LICENSE-CODE.txt](LICENSE-CODE.txt).

## 2. Appens eget innehåll

Gäller allt som har tagits fram för appen:
- glosor, uppslagsord, morfologisk analys och ordboksuppgifter (släktord, sammansatta ord, glosor per uppslagsord);
- bokstavliga översättningar, rad-för-rad-översättningar, förklaringar och textkritiska anmärkningar på alla språk;
- den moderna isländska texten där den är ett AI-utkast;
- den diplomatariska avläsningen av faksimilet;
- de rekonstruerade språkformerna;
- teman, gruppbeskrivningar, verksbeskrivningar och registret;
- gränssnittstexterna, uttalsguiden, grammatikkursen och böjningstabellerna;
- de genererade ljudfilerna i `audio/`.

Licens: **Creative Commons Erkännande–IckeKommersiell–DelaLika 4.0 Internationell (CC BY-NC-SA 4.0)**, <https://creativecommons.org/licenses/by-nc-sa/4.0/deed.sv>.

Ange som upphov: *Augat (AI-utkast, Claude)*.

**Inspelningar** som uppläsare skickar in publiceras under samma licens, med uppläsarens namn som upphov (”inläst av …” i appen och tabellen `recording` i databasen).

## 3. Material under andra villkor

Följande delar omfattas inte av punkt 1 och 2. De får användas enligt sina egna villkor. Ett förbud mot kommersiell användning kan inte läggas på dem, eftersom texter i public domain är fria och ShareAlike-licenser inte tillåter ytterligare begränsningar.

| Material | Villkor |
|---|---|
| Utgåvor och översättningar: Finnur Jónsson 1932 (text och kommentar), Erik Brate 1913, Frederik Winkel Horn 1869, Karl Gjellerup 1895, Olaf Hansen 1911, Ivar Mortensson-Egnund 1928, Henry Adams Bellows 1923 | Public domain (författarna dog senast 1939) |
| Faksimilet av Codex Regius (Wimmer & Finnur Jónsson 1891) och bilderna i `img/` | Public domain |
| Modern isländsk text och Sophus Bugges utgåva ur Wikiheimild (is.wikisource) | CC BY-SA 4.0 |
| Historiska ordformer ur Wiktionary (via kaikki.org/Wiktextract), där källan anges som Wiktionary | CC BY-SA 4.0 |
| Kontroll mot Söderwalls *Ordbok öfver svenska medeltids-språket* (Språkbanken Text) | CC BY 4.0 |
| Runsvenska ordpar ur Samnordisk runtextdatabas (Uppsala universitet) | ODbL 1.0 / DbCL 1.0. Databasen anges vid namn med länk på sidan Källor |
| Zoëgas *Concise Dictionary of Old Icelandic* 1910 | Public domain; digitaliseringen MIT (stscoundrel/old-icelandic-dictionary-py) |
| Bibliotek och typsnitt i `vendor/` (sql.js, Junicode, Noto Serif, Noto Sans Runic) | MIT respektive SIL OFL 1.1, se licensfilerna i respektive mapp och `vendor/README.md` |
| Talsyntesen espeak-ng i `vendor/espeak-ng/` (Emscripten-port av Echogarden-projektet) | GNU GPL 3.0 (`vendor/espeak-ng/COPYING`); körs som ett eget program i en web worker och får bara text från appen |

**Databasen.** `db/augat.sqlite`, textexporten `db/innehall.sql` och den fristående `standalone/data.js` innehåller material av alla dessa slag. Varje textlager i databasen anger sin källa (tabellen `source`, med licens), och appen visar källa och licens vid varje lager och på sidan **Källor**. Den som återanvänder delar av databasen ska följa villkoren för de delar som används. Delar som härrör från Wiktionary eller Wikiheimild ska delas vidare under CC BY-SA 4.0, och data ur Rundata under ODbL.

*Detta är en sammanställning av licensvillkoren, inte juridisk rådgivning.*

---

## English summary

Augat may be used, copied, modified and shared for **non-commercial purposes**.
- **Code:** PolyForm Noncommercial License 1.0.0, see [LICENSE-CODE.txt](LICENSE-CODE.txt).
- **Content created for the app:** CC BY-NC-SA 4.0, attributed as *Augat (AI-utkast, Claude)*. This covers glosses, translations, explanations, reconstructions, interface texts and the text preparation for speech synthesis. Contributed recordings are published under the same licence, credited to the reader.
- **Third-party material:** keeps its own terms, as listed in section 3:
  - public domain;
  - CC BY-SA 4.0;
  - CC BY 4.0;
  - ODbL/DbCL;
  - MIT;
  - OFL;
  - GPL 3.0 (the speech synthesizer espeak-ng, which runs as a separate program in a web worker).

  A non-commercial restriction cannot be imposed on that material. The database records the source and licence of every text layer.
