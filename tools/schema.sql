-- Augat – databasschema (databasfilen anges i js/app-info.js: db/augat.sqlite).
--
-- Databasen är källan för allt innehåll. Tabellerna är av två slag:
--   källtabeller  – skrivs för hand, av granskare (apply-review.mjs) eller som AI-utkast;
--                   ändras med verktygen i tools/ eller med valfritt SQLite-program
--   härledda      – räknas fram av tools/derive.mjs ur källtabellerna (märkta HÄRLEDD nedan);
--                   ändringar i dem skrivs över vid nästa körning
-- Webbläsaren läser databasen med sql.js (som saknar FTS5, därför FTS4).
-- Reglerna för uppslagsord (samma ord = samma uppslagsord, homonymer hålls isär) upprätthålls av
-- unika index och triggrar längre ned; stavningsnyckeln är en beräknad kolumn (STAVNING).

PRAGMA foreign_keys = ON;

CREATE TABLE meta (
  key   TEXT PRIMARY KEY,                     -- schema_version, derived_at
  value TEXT
);

-- Språk och lager --------------------------------------------------------

CREATE TABLE language (
  code              TEXT PRIMARY KEY,          -- non, is, sv, sv-old, da, da-old, no, no-old, en, en-old
  name_sv           TEXT NOT NULL,
  name_en           TEXT NOT NULL,
  speech_lang       TEXT,                      -- BCP 47 för talsyntes (sv-SE …), NULL = ingen
  is_reconstruction INTEGER NOT NULL DEFAULT 0,
  sort              INTEGER NOT NULL,
  branch            TEXT,                      -- west | east | gut | proto | other | modern (lagerväljarens grupper)
  year              INTEGER                    -- ungefärligt årtal för språkformen (historiska lager)
);

CREATE TABLE layer_type (
  code        TEXT PRIMARY KEY,                -- image, dipl, norm, modern, runes, old, wfw, literal, explain, classic, note
  name_sv     TEXT NOT NULL,
  description TEXT
);

-- Vilka (språk, lager)-kombinationer appen erbjuder, och i vilken ordning.
CREATE TABLE layer_catalog (
  lang     TEXT NOT NULL REFERENCES language(code),
  layer    TEXT NOT NULL REFERENCES layer_type(code),
  label_sv TEXT NOT NULL,
  credit   TEXT,                              -- upphov i lagerrubriken (klassiska översättningar)
  font     TEXT NOT NULL DEFAULT 'serif',     -- serif | medieval | runic
  computed INTEGER NOT NULL DEFAULT 0,        -- 1 = beräknas i klienten (runor, ord-för-ord)
  sort     INTEGER NOT NULL,
  PRIMARY KEY (lang, layer)
);

-- Källor -------------------------------------------------------------------
-- fetch-sources.mjs hämtar källor med url och file till sources/; parse-sources.mjs tolkar dem
-- med tolken `parser` (tools/lib/parsers.mjs) och skriver strofer till stanza_text.

CREATE TABLE source (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  author     TEXT,
  year       INTEGER,
  url        TEXT,
  license    TEXT,
  short      TEXT,                            -- kort namn i lagrets rubrik, t.ex. 'Brate 1913'
  work_id    TEXT REFERENCES work(id),        -- verket källan innehåller (tolkade källor)
  file       TEXT,                            -- filnamn i sources/
  parser     TEXT,                            -- tolkens namn i tools/lib/parsers.mjs
  align_with TEXT REFERENCES source(id),      -- numrera om efter textlikhet med denna källa
  images     INTEGER NOT NULL DEFAULT 0       -- källan för manuskriptfoton
);

-- Vilka textlager en tolkad källa ger: versen eller utgivarens kommentarer.
CREATE TABLE source_layer (
  source_id TEXT NOT NULL REFERENCES source(id),
  lang      TEXT NOT NULL REFERENCES language(code),
  layer     TEXT NOT NULL REFERENCES layer_type(code),
  part      TEXT NOT NULL CHECK (part IN ('verse', 'notes')),
  PRIMARY KEY (source_id, lang, layer)
);

-- Källans strofnummer -> verkets standardnummer (NULL = strofen hoppas över). Saknas en rad
-- gäller samma nummer. Flera källstrofer kan peka på samma standardstrof (slås ihop).
CREATE TABLE source_map (
  source_id TEXT NOT NULL REFERENCES source(id),
  source_no INTEGER NOT NULL,
  std_no    INTEGER,
  PRIMARY KEY (source_id, source_no)
);

-- Verk, strofer, grupper och manuskript -------------------------------------
-- Appen är generisk: ett verk kan vara en samling (Poetiska Eddan) eller en
-- dikt (Hávamál, Völuspá …). Strofer och grupper hör alltid till ett verk.

CREATE TABLE work (
  id        TEXT PRIMARY KEY,                 -- havamal, voluspa …
  parent_id TEXT REFERENCES work(id),         -- samling, t.ex. 'poetiska-eddan'
  sort         INTEGER NOT NULL,
  lang         TEXT NOT NULL REFERENCES language(code),  -- originalspråk
  stanza_count INTEGER,                                  -- NULL för samlingar
  meter        TEXT     -- versmått: standard;strofer:versmått, t.ex. 'ljóðaháttr;81-83:málaháttr'
);

CREATE TABLE work_text (
  work_id     TEXT NOT NULL REFERENCES work(id),
  lang        TEXT NOT NULL REFERENCES language(code),
  title       TEXT NOT NULL,
  subtitle    TEXT,
  description TEXT,
  PRIMARY KEY (work_id, lang)
);

CREATE TABLE stanza_group (
  id           TEXT PRIMARY KEY,               -- unikt över alla verk: 'havamal/vett'
  work_id      TEXT NOT NULL REFERENCES work(id),
  parent_id    TEXT REFERENCES stanza_group(id),
  sort         INTEGER NOT NULL,
  first_stanza INTEGER NOT NULL,               -- strofnummer inom verket
  last_stanza  INTEGER NOT NULL
);

CREATE TABLE group_text (
  group_id    TEXT NOT NULL REFERENCES stanza_group(id),
  lang        TEXT NOT NULL REFERENCES language(code),
  title       TEXT NOT NULL,
  description TEXT,
  PRIMARY KEY (group_id, lang)
);

CREATE TABLE manuscript (
  id        TEXT PRIMARY KEY,                  -- GKS2365
  shelfmark TEXT NOT NULL,                     -- GKS 2365 4to
  name      TEXT,                              -- Codex Regius
  date      TEXT,
  source_id TEXT REFERENCES source(id),        -- varifrån bilderna kommer
  image_url TEXT                               -- adressmall för fotona, {n} = bildens nummer (folio.photo)
);

CREATE TABLE folio (
  id            INTEGER PRIMARY KEY,
  manuscript_id TEXT NOT NULL REFERENCES manuscript(id),
  name          TEXT NOT NULL,                 -- 3r, 3v …
  sort          INTEGER NOT NULL,
  image_path    TEXT NOT NULL,
  photo         INTEGER,                       -- bildens nummer i källan (manuscript.image_url)
  other_before  REAL NOT NULL DEFAULT 0,       -- andel av textytan med text som inte finns i appen,
  other_after   REAL NOT NULL DEFAULT 0,       -- före respektive efter appens verk
  text_x REAL, text_y REAL, text_w REAL, text_h REAL,  -- textytans läge på fotot (andel av bilden)
  UNIQUE (manuscript_id, name)
);

-- Vilka strofer (per verk) som står på ett blad; flera verk på samma blad följer på varandra i sort-ordning.
CREATE TABLE folio_range (
  folio_id INTEGER NOT NULL REFERENCES folio(id),
  work_id  TEXT NOT NULL REFERENCES work(id),
  first    INTEGER NOT NULL,
  last     INTEGER NOT NULL,
  sort     INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (folio_id, work_id)
);

-- Strofer som saknas i huvudhandskriften: sidan i en annan handskrift, angiven för hand (y0–y1 = andel av bildens höjd).
CREATE TABLE stanza_page (
  work_id  TEXT NOT NULL REFERENCES work(id),
  number   INTEGER NOT NULL,
  folio_id INTEGER NOT NULL REFERENCES folio(id),
  y0 REAL NOT NULL, y1 REAL NOT NULL,
  PRIMARY KEY (work_id, number, folio_id)
);

CREATE TABLE stanza (
  id           INTEGER PRIMARY KEY,
  work_id      TEXT NOT NULL REFERENCES work(id),
  number       INTEGER NOT NULL,               -- standardnumrering inom verket
  group_id     TEXT NOT NULL REFERENCES stanza_group(id),
  folio_id     INTEGER REFERENCES folio(id),   -- HÄRLEDD: bladet där strofen börjar (ur folio_range)
  folio_end_id INTEGER REFERENCES folio(id),   -- HÄRLEDD: bladet där den slutar (om annat)
  gloss_source_id TEXT REFERENCES source(id),  -- upphov och status för strofens glosor (line/token)
  gloss_status    TEXT CHECK (gloss_status IN ('källa', 'ai-utkast', 'granskad', 'förslag')),
  speaker_id      TEXT REFERENCES entity(id),  -- talaren i dialogdikter (NULL = berättaren eller ingen)
  region_x REAL, region_y REAL, region_w REAL, region_h REAL,  -- (används inte; se stanza_region)
  UNIQUE (work_id, number)
);

-- Omkväden: versrader som återkommer ordagrant. Rader med samma (refrain_id, refrain_line) ska ha
-- samma ord, uppslagsord, böjning och glosor; verktygen ändrar alla på en gång och check-content kontrollerar.
CREATE TABLE refrain (
  id      TEXT PRIMARY KEY,                    -- 'voluspa/vitud'
  work_id TEXT REFERENCES work(id),            -- NULL = förekommer i flera verk
  note    TEXT
);

CREATE TABLE line (
  id            INTEGER PRIMARY KEY,
  stanza_id     INTEGER NOT NULL REFERENCES stanza(id),
  line_no       INTEGER NOT NULL,
  norm          TEXT,                          -- versraden i normaliserad stavning
  half          TEXT,                          -- ljóðaháttr: 'a', 'b' (långrad) eller 'full'
  refrain_id    TEXT REFERENCES refrain(id),
  refrain_line  INTEGER,                       -- radens plats i omkvädet
  UNIQUE (stanza_id, line_no)
);
CREATE INDEX line_stanza ON line(stanza_id);

-- Ord (ordboken är gemensam för alla verk) ----------------------------------

-- STAVNING: rena stavningsskillnader mellan utgåvor slås ihop i spelling_key (ǫ/ö/ø, ǫ́/á, ę/e,
-- œ/ǿ/æ, pt/ft), så att samma ord inte kan läggas upp två gånger med olika stavning.
CREATE TABLE lemma (
  id              INTEGER PRIMARY KEY,
  headword_norm   TEXT NOT NULL,
  pos             TEXT,
  sense           TEXT,                      -- homonymens namn (marr~hav → 'hav'), annars NULL
  homonym         INTEGER,                   -- homonymens nummer som visas (marr¹, marr²), annars NULL
  homonym_note    TEXT,                      -- vad som skiljer homonymen från de andra
  note            TEXT,                      -- redaktionell anteckning
  spelling_key    TEXT GENERATED ALWAYS AS (
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
      headword_norm, 'ǫ́', 'á'), 'Ǫ́', 'Á'), 'ǫ', 'ö'), 'Ǫ', 'Ö'), 'ø', 'ö'), 'Ø', 'Ö'), 'ǿ', 'æ'), 'œ', 'æ'),
      'Œ', 'Æ'), 'ę', 'e'), 'Ę', 'E'), 'pt', 'ft')
  ) STORED,
  headword_dipl   TEXT,
  headword_modern TEXT,
  headword_old_no TEXT,
  ipa             TEXT,
  zoega_text      TEXT,                      -- HÄRLEDD: Zoëgas ordboksartikel
  CHECK ((sense IS NULL) = (homonym IS NULL))
);
-- Samma ord (samma stavningsnyckel och ordklass) får bara ett uppslagsord; homonymer skiljs med sense.
CREATE UNIQUE INDEX lemma_word ON lemma(spelling_key, coalesce(pos, ''), coalesce(sense, ''));
CREATE UNIQUE INDEX lemma_homonym_no ON lemma(headword_norm, coalesce(pos, ''), homonym) WHERE homonym IS NOT NULL;

-- Har ett huvudord homonymer måste alla uppslagsord med det huvudordet och ordklassen vara märkta.
CREATE TRIGGER lemma_homonym_insert AFTER INSERT ON lemma
WHEN EXISTS (SELECT 1 FROM lemma l WHERE l.id <> NEW.id AND l.headword_norm = NEW.headword_norm AND l.pos IS NEW.pos
             AND (l.sense IS NULL) <> (NEW.sense IS NULL))
BEGIN SELECT RAISE(ABORT, 'homonymer: har ett huvudord homonymer måste alla uppslagsord med samma huvudord och ordklass ha sense och homonym'); END;
CREATE TRIGGER lemma_homonym_update AFTER UPDATE OF headword_norm, pos, sense ON lemma
WHEN EXISTS (SELECT 1 FROM lemma l WHERE l.id <> NEW.id AND l.headword_norm = NEW.headword_norm AND l.pos IS NEW.pos
             AND (l.sense IS NULL) <> (NEW.sense IS NULL))
BEGIN SELECT RAISE(ABORT, 'homonymer: har ett huvudord homonymer måste alla uppslagsord med samma huvudord och ordklass ha sense och homonym'); END;

-- Stavningsvarianter som inte fångas av stavningsnyckeln (t.ex. äldre eller avvikande former i utgåvorna).
-- En variant pekar på sitt uppslagsord; den kan inte samtidigt vara ett eget uppslagsord.
CREATE TABLE lemma_variant (
  lemma_id     INTEGER NOT NULL REFERENCES lemma(id) ON DELETE CASCADE,
  variant      TEXT NOT NULL,
  spelling_key TEXT GENERATED ALWAYS AS (
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
      variant, 'ǫ́', 'á'), 'Ǫ́', 'Á'), 'ǫ', 'ö'), 'Ǫ', 'Ö'), 'ø', 'ö'), 'Ø', 'Ö'), 'ǿ', 'æ'), 'œ', 'æ'),
      'Œ', 'Æ'), 'ę', 'e'), 'Ę', 'E'), 'pt', 'ft')
  ) STORED,
  note         TEXT,
  PRIMARY KEY (lemma_id, variant)
);
CREATE TRIGGER lemma_variant_insert AFTER INSERT ON lemma_variant
WHEN EXISTS (SELECT 1 FROM lemma t JOIN lemma l ON l.id <> t.id AND l.pos IS t.pos AND l.spelling_key = NEW.spelling_key
             WHERE t.id = NEW.lemma_id)
BEGIN SELECT RAISE(ABORT, 'stavningsvarianter: stavningen är redan ett eget uppslagsord med samma ordklass – slå ihop uppslagsorden först'); END;
CREATE TRIGGER lemma_is_variant AFTER INSERT ON lemma
WHEN EXISTS (SELECT 1 FROM lemma_variant v JOIN lemma t ON t.id = v.lemma_id
             WHERE v.spelling_key = NEW.spelling_key AND t.pos IS NEW.pos AND t.id <> NEW.id)
BEGIN SELECT RAISE(ABORT, 'stavningsvarianter: huvudordet är registrerat som stavningsvariant av ett annat uppslagsord'); END;

-- Sammansatta ord: delarna i ordning, med delens form i sammansättningen och dess böjning
-- (heimskringla = heims [heimr, m.sg.gen] + kringla [kringla, stam]).
CREATE TABLE lemma_part (
  lemma_id      INTEGER NOT NULL REFERENCES lemma(id) ON DELETE CASCADE,
  part_no       INTEGER NOT NULL,
  part_lemma_id INTEGER NOT NULL REFERENCES lemma(id),
  form          TEXT NOT NULL,                 -- delen som den står i ordet: heims
  morph         TEXT,                          -- delens form: m.sg.gen, eller 'stam' (stamform, ingen ändelse)
  PRIMARY KEY (lemma_id, part_no),
  CHECK (part_lemma_id <> lemma_id)
);

-- Valfri förklaring till en del av ett sammansatt ord, per språk.
CREATE TABLE lemma_part_note (
  lemma_id INTEGER NOT NULL,
  part_no  INTEGER NOT NULL,
  lang     TEXT NOT NULL REFERENCES language(code),
  note     TEXT NOT NULL,
  PRIMARY KEY (lemma_id, part_no, lang),
  FOREIGN KEY (lemma_id, part_no) REFERENCES lemma_part(lemma_id, part_no) ON DELETE CASCADE
);

-- Glosor per uppslagsord som inte kommer ur texten: färöiska (fo) och fornengelska (en-old) för
-- ord-för-ord-lagren, och grundbetydelser för uppslagsord som bara finns som delar av sammansatta ord.
CREATE TABLE lemma_gloss (
  lemma_id INTEGER NOT NULL REFERENCES lemma(id) ON DELETE CASCADE,
  lang     TEXT NOT NULL REFERENCES language(code),
  gloss    TEXT,                               -- NULL = saknas ännu
  PRIMARY KEY (lemma_id, lang)
);

-- Etymologiskt närmaste ord i ett modernt språk (släktord), med anteckning om betydelse och bruk.
-- Finns inget släktord i dag anges, om det har funnits, det äldre släktordet med tid (hist_period)
-- och källa: 'old' = medeltid (fornsvenska, forndanska, fornnorska, fornengelska), 'middle' =
-- medelengelska, 'early' = äldre nutida språk, 'dialect' = bara i dialekter.
CREATE TABLE lemma_cognate (
  lemma_id    INTEGER NOT NULL REFERENCES lemma(id) ON DELETE CASCADE,
  lang        TEXT NOT NULL,
  word        TEXT,                            -- NULL = inget släktord i dag
  note        TEXT,
  hist_word   TEXT,                            -- äldre släktord som inte längre används
  hist_period TEXT CHECK (hist_period IN ('old', 'middle', 'early', 'dialect')),
  hist_source TEXT,                            -- Söderwall, Wiktionary, AI-utkast …
  PRIMARY KEY (lemma_id, lang),
  CHECK ((hist_word IS NULL) = (hist_period IS NULL))
);

-- HÄRLEDD: historisk form av ett uppslagsord per språkform, med källa: Söderwall, Wiktionary, Rundata eller regel.
CREATE TABLE lemma_historic (
  lemma_id INTEGER NOT NULL REFERENCES lemma(id),
  lang     TEXT NOT NULL REFERENCES language(code),
  form     TEXT NOT NULL,
  source   TEXT NOT NULL,
  PRIMARY KEY (lemma_id, lang)
);

CREATE TABLE token (
  id        INTEGER PRIMARY KEY,
  line_id   INTEGER NOT NULL REFERENCES line(id) ON DELETE CASCADE,
  pos       INTEGER NOT NULL,                  -- ordning i raden
  surface   TEXT,                              -- ordet med skiljetecken, som det visas
  dipl      TEXT,
  norm      TEXT,
  modern_is TEXT,
  old_no    TEXT,
  lemma_id  INTEGER REFERENCES lemma(id),      -- NULL = ännu inte bestämt (förslag)
  morph     TEXT,
  note      TEXT,                              -- anteckning till granskaren (t.ex. andra möjliga analyser)
  UNIQUE (line_id, pos)
);

CREATE INDEX token_line ON token(line_id);
CREATE INDEX token_lemma ON token(lemma_id);

-- Glosor per ord. sv, da, no, en är källdata; fo och <språk>-ety är HÄRLEDDA.
CREATE TABLE token_gloss (
  token_id INTEGER NOT NULL REFERENCES token(id) ON DELETE CASCADE,
  lang     TEXT NOT NULL,                      -- språkkod, eller glosvariant som sv-ety (etymologiskt närmaste ord)
  gloss    TEXT NOT NULL,
  PRIMARY KEY (token_id, lang)
);

-- HÄRLEDD: grundbetydelser per uppslagsord (de vanligaste glosorna, annars lemma_gloss).
CREATE TABLE lemma_translation (
  lemma_id    INTEGER NOT NULL REFERENCES lemma(id),
  lang        TEXT NOT NULL REFERENCES language(code),
  translation TEXT NOT NULL,
  PRIMARY KEY (lemma_id, lang)
);

-- HÄRLEDD: alla stavningar och böjningsformer som leder till ett uppslagsord (sökning, tooltip).
CREATE TABLE lemma_form (
  lemma_id    INTEGER NOT NULL REFERENCES lemma(id),
  form        TEXT NOT NULL,
  form_folded TEXT NOT NULL
);
CREATE INDEX lemma_form_folded ON lemma_form(form_folded);

-- Böjningsmönster för mönsterord (grammatikvyn och ordboken). kind: noun (rad sg/pl, kolumn kasus),
-- person (sg/du/pl × kasus), gendered (sg.m … pl.n × kasus), verb (pres/pret × person).
CREATE TABLE paradigm (
  lemma_id INTEGER PRIMARY KEY REFERENCES lemma(id),
  kind     TEXT NOT NULL CHECK (kind IN ('noun', 'person', 'gendered', 'verb')),
  gender   TEXT,
  weak     INTEGER NOT NULL DEFAULT 0,
  strong   INTEGER NOT NULL DEFAULT 0,
  pp       TEXT,                               -- perfekt particip (verb)
  sort     INTEGER NOT NULL
);
CREATE TABLE paradigm_form (
  lemma_id INTEGER NOT NULL REFERENCES paradigm(lemma_id) ON DELETE CASCADE,
  row      TEXT NOT NULL,                      -- sg, pl, du, sg.m …, pres, pret
  col      INTEGER NOT NULL,                   -- kasus (nom, ack, dat, gen) eller person (1sg … 3pl), från 0
  form     TEXT NOT NULL,
  PRIMARY KEY (lemma_id, row, col)
);

-- HÄRLEDD: böjningen för alla böjliga uppslagsord (derive.mjs, tools/lib/non-inflect.mjs). Grunden är
-- ett handskrivet mönster (paradigm), Zoëgas uppgifter, regelbundna mönster eller bara belagda former;
-- attested = formen finns i texterna. Samma rader och kolumner som paradigm_form.
CREATE TABLE inflection (
  lemma_id INTEGER PRIMARY KEY REFERENCES lemma(id),
  kind     TEXT NOT NULL CHECK (kind IN ('noun', 'person', 'gendered', 'verb')),
  gender   TEXT,
  weak     INTEGER NOT NULL DEFAULT 0,
  strong   INTEGER NOT NULL DEFAULT 0,
  pp       TEXT,
  basis    TEXT NOT NULL CHECK (basis IN ('mönster', 'zoega', 'regel', 'belagd'))
);
CREATE TABLE inflection_form (
  lemma_id INTEGER NOT NULL REFERENCES inflection(lemma_id) ON DELETE CASCADE,
  row      TEXT NOT NULL,
  col      INTEGER NOT NULL,
  form     TEXT NOT NULL,
  attested INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (lemma_id, row, col)
);

-- Textlager ----------------------------------------------------------------

CREATE TABLE stanza_text (
  stanza_id INTEGER NOT NULL REFERENCES stanza(id),
  lang      TEXT NOT NULL REFERENCES language(code),
  layer     TEXT NOT NULL REFERENCES layer_type(code),
  source_id TEXT NOT NULL REFERENCES source(id),
  status    TEXT NOT NULL CHECK (status IN ('källa', 'ai-utkast', 'granskad', 'rekonstruktion', 'förslag')),
  text      TEXT NOT NULL,
  derived   INTEGER NOT NULL DEFAULT 0,        -- 1 = HÄRLEDD (ord-för-ord, etymologiska och historiska lager)
  PRIMARY KEY (stanza_id, lang, layer, source_id)
);

-- Teman ----------------------------------------------------------------------

-- Teman är gemensamma för alla verk; kopplingen går via stanza.id.
CREATE TABLE theme (
  id   TEXT PRIMARY KEY,
  sort INTEGER NOT NULL
);

CREATE TABLE theme_text (
  theme_id TEXT NOT NULL REFERENCES theme(id),
  lang     TEXT NOT NULL REFERENCES language(code),
  name     TEXT NOT NULL,
  synonyms TEXT,                               -- kommaseparerade sökord
  PRIMARY KEY (theme_id, lang)
);

CREATE TABLE stanza_theme (
  stanza_id INTEGER NOT NULL REFERENCES stanza(id),
  theme_id  TEXT NOT NULL REFERENCES theme(id),
  derived   INTEGER NOT NULL DEFAULT 0,          -- 1 = HÄRLEDD ur theme_lemma (derive.mjs)
  PRIMARY KEY (stanza_id, theme_id)
);
-- Uppslagsord som hör till ett tema: strofer där något av dem förekommer får temat (derive.mjs).
CREATE TABLE theme_lemma (
  theme_id TEXT NOT NULL REFERENCES theme(id) ON DELETE CASCADE,
  lemma_id INTEGER NOT NULL REFERENCES lemma(id) ON DELETE CASCADE,
  PRIMARY KEY (theme_id, lemma_id)
);

-- Ljud -----------------------------------------------------------------------

-- Uppläsare för inspelningar i audio/<verk>/ (förs in av tools/import-recordings.mjs).
CREATE TABLE recording (
  path   TEXT PRIMARY KEY,                     -- audio/havamal/076.non.norm.webm
  reader TEXT,
  date   TEXT
);

-- HÄRLEDD: ljud för enskilda ord (uppslagsord och uttalsguidens exempel): audio/ord/<wordAudioKey>.tts.mp3
CREATE TABLE word_audio (
  key  TEXT PRIMARY KEY,
  path TEXT NOT NULL
);

-- HÄRLEDD: ljudfiler per strof (filerna i audio/<verk>/).
CREATE TABLE audio (
  stanza_id INTEGER NOT NULL REFERENCES stanza(id),
  lang      TEXT NOT NULL REFERENCES language(code),
  layer     TEXT NOT NULL REFERENCES layer_type(code),
  path      TEXT NOT NULL,
  kind      TEXT NOT NULL CHECK (kind IN ('tts-ipa', 'inspelning')),
  reader    TEXT,                               -- uppläsare (inspelningar)
  PRIMARY KEY (stanza_id, lang, layer)
);

-- HÄRLEDD
CREATE TABLE stanza_ipa (
  stanza_id INTEGER NOT NULL REFERENCES stanza(id),
  lang      TEXT NOT NULL REFERENCES language(code),
  ipa       TEXT NOT NULL,
  PRIMARY KEY (stanza_id, lang)
);

-- HÄRLEDD: fulltextsökning (diakritikvikt text, se js/fold.js) --------------

CREATE VIRTUAL TABLE search_fts USING fts4(
  stanza_id, lang, layer, source_id, text_folded,
  notindexed=stanza_id, notindexed=lang, notindexed=layer, notindexed=source_id,
  tokenize=unicode61 "remove_diacritics=2"
);

-- Gränssnittet: språk, texter, lagerförval och uttalsguide ------------------

-- Gränssnittsspråken: eget namn i språkväljaren och reservordningen för innehåll som saknas på språket.
CREATE TABLE ui_language (
  code        TEXT PRIMARY KEY REFERENCES language(code),
  sort        INTEGER NOT NULL,
  name_native TEXT NOT NULL,                     -- Svenska, Dansk, Íslenska …
  fallback    TEXT NOT NULL                      -- reservordning, t.ex. 'da,no,sv,en'
);

-- Alla texter i gränssnittet, per nyckel och språk. Platshållare: {namn} fylls i av t(); {app} är appens
-- namn; {n|strof|strofer} ger talet och rätt numerusform enligt språkets pluralregler (Intl.PluralRules).
CREATE TABLE ui_text (
  key  TEXT NOT NULL,
  lang TEXT NOT NULL REFERENCES ui_language(code),
  text TEXT NOT NULL,
  PRIMARY KEY (key, lang)
);

-- Förval i lagerväljaren (namnet är gränssnittstexten preset.<id>). Förvalet 'start' saknar rader:
-- det följer gränssnittsspråket (startLayers i js/state.js).
CREATE TABLE layer_preset (
  id   TEXT PRIMARY KEY,
  sort INTEGER NOT NULL
);
CREATE TABLE layer_preset_item (
  preset_id TEXT NOT NULL REFERENCES layer_preset(id) ON DELETE CASCADE,
  sort      INTEGER NOT NULL,
  lang      TEXT NOT NULL,
  layer     TEXT NOT NULL,
  PRIMARY KEY (preset_id, sort),
  FOREIGN KEY (lang, layer) REFERENCES layer_catalog(lang, layer)
);

-- Uttalsguidens bokstäver: bokstav, IPA, beskrivning (gränssnittstexten pron.<desc_key>) och exempelord.
CREATE TABLE pronunciation_sound (
  sort     INTEGER PRIMARY KEY,
  letters  TEXT NOT NULL,
  ipa      TEXT NOT NULL,
  desc_key TEXT NOT NULL,
  example  TEXT NOT NULL
);

-- Register över personer, väsen, platser och begrepp (gemensamt för alla verk) -----

CREATE TABLE entity (
  id   TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                          -- gud, person, jätte, dvärg, väsen, plats, föremål, begrepp
  sort INTEGER NOT NULL
);

CREATE TABLE entity_text (
  entity_id   TEXT NOT NULL REFERENCES entity(id),
  lang        TEXT NOT NULL REFERENCES language(code),
  name        TEXT NOT NULL,
  description TEXT,
  PRIMARY KEY (entity_id, lang)
);

CREATE TABLE entity_lemma (
  entity_id TEXT NOT NULL REFERENCES entity(id),
  lemma_id  INTEGER NOT NULL REFERENCES lemma(id),
  PRIMARY KEY (entity_id, lemma_id)
);

-- HÄRLEDD: ungefärlig position för en strof på ett blad (andel av bildens höjd/bredd, 0–1).
CREATE TABLE stanza_region (
  stanza_id INTEGER NOT NULL REFERENCES stanza(id),
  folio_id  INTEGER NOT NULL REFERENCES folio(id),
  x REAL NOT NULL, y REAL NOT NULL, w REAL NOT NULL, h REAL NOT NULL,
  PRIMARY KEY (stanza_id, folio_id)
);
