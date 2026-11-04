# Licens för Augat

Copyright © 2026 Martin. Alla rättigheter som inte uttryckligen ges nedan förbehålls.

Augat får användas för **icke-kommersiella ändamål**, till exempel studier, undervisning, forskning och privat bruk. Programkoden får inte ändras eller spridas vidare. Appens eget innehåll får delas oförändrat med källangivelse men inte bearbetas. All annan användning, bland annat kommersiell användning och bearbetningar, kräver skriftligt tillstånd från upphovsmannen. Tillstånd begärs i ett ärende (*issue*) i projektets repo.

**Undantag för bidrag.** Du får ändra kod och innehåll i en egen kopia av repot, men bara för att föreslå ändringarna för projektet (i ett ärende eller en pull request). Se [CONTRIBUTING.md](CONTRIBUTING.md).

Appen innehåller också material från andra källor. Det materialet behåller sina egna licenser, se avsnitt 3.

## 1. Programkod

Gäller `index.html`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `icons/`, `css/`, `js/`, `tools/`, `.github/` och den genererade `standalone/app.js`.

Licens: **PolyForm Strict License 1.0.0**. Hela texten finns i [LICENSE-CODE.txt](LICENSE-CODE.txt). Koden får användas för icke-kommersiella ändamål men inte ändras, spridas vidare eller licensieras vidare.

## 2. Appens eget innehåll

Gäller allt som har tagits fram för appen:
- glosor, uppslagsord, morfologisk analys och ordboksuppgifter (släktord, sammansatta ord, glosor per uppslagsord);
- bokstavliga översättningar, rad-för-rad-översättningar, förklaringar och textkritiska anmärkningar på alla språk;
- den moderna isländska texten där den är ett AI-utkast;
- den diplomatariska avläsningen av faksimilet;
- de rekonstruerade språkformerna;
- teman, gruppbeskrivningar, verksbeskrivningar och registret;
- gränssnittstexterna, uttalsguiden, grammatikkursen och böjningstabellerna;
- textförberedelsen för talsyntesen (`js/tts.js`).

Licens: **Creative Commons Erkännande–IckeKommersiell–IngaBearbetningar 4.0 Internationell (CC BY-NC-ND 4.0)**, <https://creativecommons.org/licenses/by-nc-nd/4.0/deed.sv>. Innehållet får kopieras och delas oförändrat för icke-kommersiella ändamål, med källangivelse, men inte bearbetas.

Ange som upphov: *Augat (AI-utkast, Claude)*.

**Databasen som helhet** är dessutom skyddad som katalog enligt 49 § upphovsrättslagen. Det gäller även de delar som var för sig saknar upphovsrättsligt skydd.

**Inspelningar och granskningar** som skickas in publiceras under samma licens, med bidragsgivarens namn (”inläst av …” i appen och tabellen `recording` i databasen). Bidragsgivaren ger samtidigt upphovsmannen rätt att använda, bearbeta och licensiera bidraget, även kommersiellt, se [CONTRIBUTING.md](CONTRIBUTING.md).

## 3. Material under andra villkor

Följande delar omfattas inte av punkt 1 och 2. De får användas enligt sina egna villkor. Begränsningarna i punkt 1 och 2 kan inte läggas på dem, eftersom texter i public domain är fria och ShareAlike-licenser och GPL inte tillåter ytterligare begränsningar.

| Material | Villkor |
|---|---|
| Utgåvor och översättningar: Finnur Jónsson 1932 (text och kommentar), Erik Brate 1913, Frederik Winkel Horn 1869, Karl Gjellerup 1895, Olaf Hansen 1911, Ivar Mortensson-Egnund 1928, Henry Adams Bellows 1923 | Public domain (författarna dog senast 1939) |
| Fotona i `img/` från handrit.is: GKS 2365 4to (Codex Regius) och AM 738 4to (Stofnun Árna Magnússonar í íslenskum fræðum), AM 544 4to (Den Arnamagnæanske Samling) | Fria för alla att använda och återpublicera, enligt besked från Stofnun Árna Magnússonar den 3 november 2026 om bilderna på handrit.is |
| Faksimilutgåvan av Codex Regius (Wimmer & Finnur Jónsson 1891), grund för den diplomatariska avläsningen | Public domain |
| Modern isländsk text och Sophus Bugges utgåva ur Wikiheimild (is.wikisource) | CC BY-SA 4.0 |
| Historiska ordformer ur Wiktionary (via kaikki.org/Wiktextract), där källan anges som Wiktionary | CC BY-SA 4.0 |
| Kontroll mot Söderwalls *Ordbok öfver svenska medeltids-språket* (Språkbanken Text) | CC BY 4.0 |
| Runsvenska ordpar ur Samnordisk runtextdatabas (Uppsala universitet) | ODbL 1.0 / DbCL 1.0. Databasen anges vid namn med länk på sidan Källor |
| Zoëgas *Concise Dictionary of Old Icelandic* 1910 | Public domain; digitaliseringen MIT (stscoundrel/old-icelandic-dictionary-py) |
| Bibliotek och typsnitt i `vendor/` (sql.js, Junicode, Noto Serif, Noto Sans Runic) | MIT respektive SIL OFL 1.1, se licensfilerna i respektive mapp och `vendor/README.md` |
| Talsyntesen espeak-ng i `vendor/espeak-ng/` (Emscripten-port av Echogarden-projektet) | GNU GPL 3.0 (`vendor/espeak-ng/COPYING`); körs som ett eget program i en web worker och får bara text från appen. Källkoden anges i `vendor/espeak-ng/README.md` |

**Databasen.** `db/augat.sqlite`, textexporten `db/innehall.sql` och den fristående `standalone/data.js` innehåller material av alla dessa slag. Varje textlager i databasen anger sin källa (tabellen `source`, med licens), och appen visar källa och licens vid varje lager och på sidan **Källor**. Den som återanvänder delar av databasen ska följa villkoren för de delar som används. Delar som härrör från Wiktionary eller Wikiheimild ska delas vidare under CC BY-SA 4.0, och data ur Rundata under ODbL.

*Detta är en sammanställning av licensvillkoren, inte juridisk rådgivning.*

---

## English summary

Copyright © 2026 Martin. All rights not expressly granted are reserved. Augat may be used for **non-commercial purposes**. Commercial use and adaptations require written permission.
- **Code:** PolyForm Strict License 1.0.0, see [LICENSE-CODE.txt](LICENSE-CODE.txt). Non-commercial use only; no changes and no redistribution.
- **Content created for the app:** CC BY-NC-ND 4.0, attributed as *Augat (AI-utkast, Claude)*. It may be shared unchanged for non-commercial purposes, but not adapted. This covers glosses, translations, explanations, reconstructions, interface texts and the text preparation for speech synthesis. The database as a whole is also protected as a catalogue under Swedish copyright law (section 49).
- **Contributions:** recordings and reviews are published under the same licence, credited to the contributor. Contributors grant the author the right to use, adapt and license them, including commercially.
- **Third-party material:** keeps its own terms, as listed in section 3:
  - public domain;
  - CC BY-SA 4.0;
  - CC BY 4.0;
  - ODbL/DbCL;
  - MIT;
  - OFL;
  - GPL 3.0 (the speech synthesizer espeak-ng, which runs as a separate program in a web worker);
  - the photographs of GKS 2365 4to, AM 738 4to and AM 544 4to in `img/`, from handrit.is, which according to Stofnun Árna Magnússonar í íslenskum fræðum (3 November 2026) are free for everyone to use and republish.

  The restrictions above cannot be imposed on that material. The database records the source and licence of every text layer.
