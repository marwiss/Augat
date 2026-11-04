# Augat

**Read the Poetic Edda stanza by stanza** – manuscript, Old Norse, runes and translations side by side, in six interface languages (Swedish, Danish, Norwegian, English, Icelandic, Faroese).

*Augat* is Old Norse for "the eye": Odin's eye, which he gave up in Mímir's well in exchange for wisdom. The icon shows the eye lying at the bottom of the well.

Augat is a static web app written in plain JavaScript, with no framework and no build step for the app itself. All content lives in one SQLite database that the browser reads with [sql.js](https://sql.js.org/). The app works offline as a PWA, and it also runs when you open `index.html` straight from disk.

## Contents

| Poem | Stanzas | Classic translations |
|---|---|---|
| Völuspá | 66 | Brate 1913 · Gjellerup 1895 · Olaf Hansen 1911 · Mortensson-Egnund 1928 · Bellows 1923 |
| Hávamál | 164 | Brate 1913 · Winkel Horn 1869 · Olaf Hansen 1911 (selection) · Mortensson-Egnund 1928 · Bellows 1923 |
| Vafþrúðnismál | 55 | Brate 1913 · Olaf Hansen 1911 · Mortensson-Egnund 1928 · Bellows 1923 |
| Grímnismál | 54 | 〃 |
| Lokasenna | 65 | 〃 |
| Þrymskviða | 32 | 〃 |
| Sigrdrífumál | 37 | 〃 (stanzas 29–37 survive only in later paper manuscripts) |

Each stanza can be shown in parallel layers:
- the manuscript page (colour photographs from [handrit.is](https://handrit.is/manuscript/view/en/GKS04-2365): the Codex Regius, with Hauksbók for three stanzas of Völuspá and AM 738 4to for the end of Sigrdrífumál);
- a diplomatic transcription and normalised Old Norse (Finnur Jónsson 1932);
- runes, IPA, and metre with alliteration;
- modern Icelandic;
- word for word, literal meaning, line by line with etymological notes, and explanations and textual notes, in Swedish, Danish, Norwegian, English and Faroese;
- reconstructed historical language stages: Proto-Norse, Runic Swedish, Old Norwegian, Old Swedish, Old Danish, Old Gutnish and Old English.

Hover over any word to see its translation, headword, grammatical analysis and cognates. Other features:
- a dictionary of about 2,200 headwords, with Zoëga's 1910 entries, inflection tables with an example line for each attested form, and a list of the 1,000 most common words;
- a register of persons and places;
- 202 themes and full-text search;
- learning tools: flashcards, a grammar course, quizzes, memorising and a pronunciation guide;
- read-aloud for every layer: the browser's own voice where one exists, otherwise the eSpeak NG synthesizer running in the browser (no stored audio files), and a review mode for the AI drafts.

## Download

Download `augat-<version>.zip` from the latest [release](../../releases), unpack it and open `index.html` in your browser. No installation and no internet connection are needed. Read-aloud with eSpeak NG needs a web server (see below); from disk, only the browser's own voices are used.

## Quick start

```sh
node tools/serve.mjs          # http://localhost:8000
```

You can also open `index.html` directly in a browser. The tools need **Node 24 or later**, which has `node:sqlite` built in. There are no npm dependencies.

To publish the site, see [docs/drift.md](docs/drift.md):
```sh
node tools/build-site.mjs     # writes dist/ for any static web server
```

## Documentation

| Document | Contents |
|---|---|
| [docs/utveckling.md](docs/utveckling.md) | Developer guide (Swedish): database, tools, adding a poem, the stanza text format, translating the interface |
| [docs/drift.md](docs/drift.md) | Deployment (Swedish): GitHub releases, Apache, nginx, security headers, sizes |
| [docs/integritet.md](docs/integritet.md) | Privacy: no tracking, everything stays in your browser |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to review translations, record readings or contribute code |
| [CHANGELOG.md](CHANGELOG.md) | Version history |
| [SECURITY.md](SECURITY.md) | Reporting security issues |

## Status of the content

Each layer is labelled in the app:
- **Source:** text from a published edition or translation.
- **AI draft:** written for the app with the help of an AI model and not yet reviewed. This covers the glosses, literal translations, explanations, textual notes, the reading of the diplomatic text, and the Icelandic and Faroese texts.
- **Reconstruction:** illustrative historical language forms. The poems survive only in Old Icelandic.

Corrections are very welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

Copyright © 2026 Martin. Augat may be used for **non-commercial purposes**. Commercial use and adaptations require written permission. See [LICENSE.md](LICENSE.md):
- **Code:** PolyForm Strict 1.0.0. No changes and no redistribution.
- **Content made for the app:** CC BY-NC-ND 4.0. It may be shared unchanged with attribution, as *Augat (AI-utkast, Claude)*, but not adapted.
- **Contributions:** see [CONTRIBUTING.md](CONTRIBUTING.md) for the contributor terms.
- **Third-party material keeps its own terms:**
  - public-domain editions and translations;
  - Wikisource/Wiktionary material under CC BY-SA 4.0;
  - Söderwall under CC BY 4.0;
  - Rundata under ODbL/DbCL;
  - the libraries and fonts in `vendor/`, including the speech synthesizer espeak-ng under GPL 3.0;
  - the manuscript photographs from handrit.is, which Stofnun Árna Magnússonar í íslenskum fræðum states are free to use and republish.

---

## På svenska

Augat är en webbapp för att läsa Poetiska Eddan strof för strof: manuskript, fornisländska, runor och översättningar i parallella lager, med gränssnitt på sex språk. Allt innehåll ligger i en SQLite-databas (`db/augat.sqlite`), som är källan för allt och som webbläsaren läser direkt. Utvecklardokumentationen finns i [docs/utveckling.md](docs/utveckling.md) och driftanvisningarna i [docs/drift.md](docs/drift.md).
