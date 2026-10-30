-- Schemaversion 3: gränssnittets texter, språk, lagerförval och uttalsguiden flyttas från JS-filer till databasen.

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
