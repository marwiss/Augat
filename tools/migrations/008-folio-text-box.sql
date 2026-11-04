-- Schemaversion 8: manuskriptbilderna är färgfoton från handrit.is i stället för faksimilet 1891. Institutets besked
-- 2026-11-03 är att bilderna på handrit.is är fria för alla att använda och återpublicera. Fotona är olika beskurna,
-- så textytan anges per blad. Källans adress är handskriftens post, så en särskild kataloglänk behövs inte längre.
ALTER TABLE folio ADD COLUMN text_x REAL;
ALTER TABLE folio ADD COLUMN text_y REAL;
ALTER TABLE folio ADD COLUMN text_w REAL;
ALTER TABLE folio ADD COLUMN text_h REAL;
ALTER TABLE manuscript DROP COLUMN text_x;
ALTER TABLE manuscript DROP COLUMN text_y;
ALTER TABLE manuscript DROP COLUMN text_w;
ALTER TABLE manuscript DROP COLUMN text_h;
ALTER TABLE manuscript DROP COLUMN catalog_url;

UPDATE source SET images = 0 WHERE id = 'facs1891';
INSERT INTO source (id, title, author, url, license, images) VALUES (
  'handrit', 'GKS 2365 4to, Stofnun Árna Magnússonar í íslenskum fræðum (handrit.is)', 'Stofnun Árna Magnússonar í íslenskum fræðum',
  'https://handrit.is/manuscript/view/en/GKS04-2365', 'Fria att använda och återpublicera (besked från institutet 2026)', 1);
UPDATE manuscript SET source_id = 'handrit', image_url = 'https://myndir.handrit.is/file/Handrit.is/GKS%202365%204to/{n}/SECONDARY_DISPLAY' WHERE id = 'GKS2365';

DELETE FROM ui_text WHERE key = 'stanza.colorImages';
INSERT INTO ui_text (key, lang, text) VALUES
  ('source.handrit.license', 'sv', 'Fria att använda och återpublicera (besked från institutet 2026)'),
  ('source.handrit.license', 'da', 'Frie at bruge og genudgive (meddelelse fra instituttet 2026)'),
  ('source.handrit.license', 'no', 'Frie å bruke og publisere på nytt (melding fra instituttet 2026)'),
  ('source.handrit.license', 'en', 'Free to use and republish (statement from the institute, 2026)'),
  ('source.handrit.license', 'is', 'Öllum frjálsar til afnota og endurbirtingar (svar frá stofnuninni 2026)'),
  ('source.handrit.license', 'fo', 'Frítt at nýta og endurútgeva (svar frá stovninum 2026)');
