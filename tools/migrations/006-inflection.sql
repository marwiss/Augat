-- Schemaversion 6: böjning för alla böjliga uppslagsord (härledd av derive.mjs med tools/lib/non-inflect.mjs).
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
INSERT INTO ui_text (key, lang, text) VALUES
  ('lexicon.inflectionNote', 'sv', 'Fetstilta former finns i texterna; övriga är bildade efter {basis} och kan avvika i enskildheter.'),
  ('lexicon.inflectionNote', 'da', 'Former med fed skrift findes i teksterne; de øvrige er dannet efter {basis} og kan afvige i enkeltheder.'),
  ('lexicon.inflectionNote', 'no', 'Former i halvfet skrift finnes i tekstene; de andre er dannet etter {basis} og kan avvike i enkeltheter.'),
  ('lexicon.inflectionNote', 'en', 'Forms in bold occur in the texts; the others are formed from {basis} and may differ in details.'),
  ('lexicon.inflectionNote', 'is', 'Feitletraðar myndir koma fyrir í textunum; hinar eru myndaðar eftir {basis} og geta vikið frá í einstökum atriðum.'),
  ('lexicon.inflectionNote', 'fo', 'Feitir formar finnast í tekstunum; hinir eru myndaðir eftir {basis} og kunnu víkja frá í smálutum.'),
  ('lexicon.basis.zoega', 'sv', 'Zoëgas uppgifter och regelbundna böjningsmönster'),
  ('lexicon.basis.zoega', 'da', 'Zoëgas oplysninger og regelmæssige bøjningsmønstre'),
  ('lexicon.basis.zoega', 'no', 'Zoëgas opplysninger og regelmessige bøyningsmønstre'),
  ('lexicon.basis.zoega', 'en', 'Zoëga''s dictionary and regular inflection patterns'),
  ('lexicon.basis.zoega', 'is', 'upplýsingum Zoëga og reglulegum beygingarmynstrum'),
  ('lexicon.basis.zoega', 'fo', 'upplýsingum hjá Zoëga og regluligum bendingarmynstrum'),
  ('lexicon.basis.regel', 'sv', 'regelbundna böjningsmönster'),
  ('lexicon.basis.regel', 'da', 'regelmæssige bøjningsmønstre'),
  ('lexicon.basis.regel', 'no', 'regelmessige bøyningsmønstre'),
  ('lexicon.basis.regel', 'en', 'regular inflection patterns'),
  ('lexicon.basis.regel', 'is', 'reglulegum beygingarmynstrum'),
  ('lexicon.basis.regel', 'fo', 'regluligum bendingarmynstrum'),
  ('lexicon.attestedOnly', 'sv', 'Böjningen kan inte bildas efter regler; tabellen visar de former som finns i texterna.'),
  ('lexicon.attestedOnly', 'da', 'Bøjningen kan ikke dannes efter regler; tabellen viser de former, der findes i teksterne.'),
  ('lexicon.attestedOnly', 'no', 'Bøyningen kan ikke dannes etter regler; tabellen viser formene som finnes i tekstene.'),
  ('lexicon.attestedOnly', 'en', 'The inflection cannot be formed by rule; the table shows the forms found in the texts.'),
  ('lexicon.attestedOnly', 'is', 'Beygingin verður ekki mynduð eftir reglum; taflan sýnir þær myndir sem koma fyrir í textunum.'),
  ('lexicon.attestedOnly', 'fo', 'Bendingin kann ikki myndast eftir reglum; talvan vísir teir formarnar, sum finnast í tekstunum.'),
  ('lexicon.examples', 'sv', 'Exempel ur texterna'),
  ('lexicon.examples', 'da', 'Eksempler fra teksterne'),
  ('lexicon.examples', 'no', 'Eksempler fra tekstene'),
  ('lexicon.examples', 'en', 'Examples from the texts'),
  ('lexicon.examples', 'is', 'Dæmi úr textunum'),
  ('lexicon.examples', 'fo', 'Dømi úr tekstunum');
