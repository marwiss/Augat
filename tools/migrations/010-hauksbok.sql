-- Schemaversion 10: Völuspá 34, 54 och 65 står inte i Codex Regius och visas ur Hauksbók. Beskedet från handrit.is
-- (2026-11-03) gäller alla bilder som visas där, så villkorstexten nämner webbplatsen i stället för "institutet".
INSERT INTO source (id, title, author, url, license, images) VALUES (
  'handrit-am544', 'AM 544 4to (Hauksbók, ca 1290–1360), Den Arnamagnæanske Samling (handrit.is)', 'Den Arnamagnæanske Samling, Københavns Universitet',
  'https://handrit.is/manuscript/view/en/AM04-0544', 'Fria att använda och återpublicera (besked från handrit.is 2026)', 1);
INSERT INTO manuscript (id, shelfmark, name, date, source_id, image_url) VALUES (
  'AM544', 'AM 544 4to', 'Hauksbók', 'ca 1290–1360', 'handrit-am544', 'https://myndir.handrit.is/file/Handrit.is/AM%20544%204to/{n}/SECONDARY_DISPLAY');
INSERT INTO folio (manuscript_id, name, sort, image_path, photo, text_x, text_y, text_w, text_h) VALUES
  ('AM544', '20v', 1, 'img/AM544/20v.jpg', 43, 0.37, 0.06, 0.615, 0.80),
  ('AM544', '21r', 2, 'img/AM544/21r.jpg', 44, 0.05, 0.08, 0.58, 0.34);
INSERT INTO stanza_page (work_id, number, folio_id, y0, y1)
  SELECT 'voluspa', v.number, f.id, v.y0, v.y1
  FROM (
    SELECT 34 AS number, '20v' AS folio, 0.274 AS y0, 0.316 AS y1
    UNION ALL SELECT 54, '21r', 0.105, 0.155
    UNION ALL SELECT 65, '21r', 0.345, 0.378
  ) v JOIN folio f ON f.manuscript_id = 'AM544' AND f.name = v.folio;

UPDATE source SET license = 'Fria att använda och återpublicera (besked från handrit.is 2026)' WHERE id IN ('handrit', 'handrit-am738');
UPDATE ui_text SET text = 'Fria att använda och återpublicera (besked från handrit.is 2026)' WHERE key = 'license.handritFree' AND lang = 'sv';
UPDATE ui_text SET text = 'Frie at bruge og genudgive (meddelelse fra handrit.is 2026)' WHERE key = 'license.handritFree' AND lang = 'da';
UPDATE ui_text SET text = 'Frie å bruke og publisere på nytt (melding fra handrit.is 2026)' WHERE key = 'license.handritFree' AND lang = 'no';
UPDATE ui_text SET text = 'Free to use and republish (statement from handrit.is, 2026)' WHERE key = 'license.handritFree' AND lang = 'en';
UPDATE ui_text SET text = 'Öllum frjálsar til afnota og endurbirtingar (svar frá handrit.is 2026)' WHERE key = 'license.handritFree' AND lang = 'is';
UPDATE ui_text SET text = 'Frítt at nýta og endurútgeva (svar frá handrit.is 2026)' WHERE key = 'license.handritFree' AND lang = 'fo';
