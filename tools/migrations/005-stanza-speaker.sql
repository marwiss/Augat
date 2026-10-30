-- Schemaversion 5: talaren i dialogdikterna (Vafþrúðnismál, Lokasenna …), som en post i registret.
ALTER TABLE stanza ADD COLUMN speaker_id TEXT REFERENCES entity(id);
INSERT INTO ui_text (key, lang, text) VALUES
  ('stanza.speaker', 'sv', 'Talare: {name}'),
  ('stanza.speaker', 'da', 'Taler: {name}'),
  ('stanza.speaker', 'no', 'Taler: {name}'),
  ('stanza.speaker', 'en', 'Speaker: {name}'),
  ('stanza.speaker', 'is', 'Mælandi: {name}'),
  ('stanza.speaker', 'fo', 'Talari: {name}');
