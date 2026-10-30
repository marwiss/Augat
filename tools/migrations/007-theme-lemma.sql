-- Schemaversion 7: teman kopplade till uppslagsord. derive.mjs ger varje strof där något av temats
-- uppslagsord förekommer temat (stanza_theme.derived = 1); handsatta teman (derived = 0) står kvar.
CREATE TABLE theme_lemma (
  theme_id TEXT NOT NULL REFERENCES theme(id) ON DELETE CASCADE,
  lemma_id INTEGER NOT NULL REFERENCES lemma(id) ON DELETE CASCADE,
  PRIMARY KEY (theme_id, lemma_id)
);
ALTER TABLE stanza_theme ADD COLUMN derived INTEGER NOT NULL DEFAULT 0;
