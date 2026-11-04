-- Schemaversion 9: strofer som saknas i huvudhandskriften kan kopplas för hand till en sida i en annan handskrift.
CREATE TABLE stanza_page (
  work_id  TEXT NOT NULL REFERENCES work(id),
  number   INTEGER NOT NULL,
  folio_id INTEGER NOT NULL REFERENCES folio(id),
  y0 REAL NOT NULL, y1 REAL NOT NULL,
  PRIMARY KEY (work_id, number, folio_id)
);

-- Sigrdrífumál 30–37 står inte i Codex Regius. AM 738 4to (1680) har diktens slut (katalogens notering: "Kvæðislokin eru hér með").
INSERT INTO source (id, title, author, url, license, images) VALUES (
  'handrit-am738', 'AM 738 4to (Edda oblongata, 1680), Stofnun Árna Magnússonar í íslenskum fræðum (handrit.is)', 'Stofnun Árna Magnússonar í íslenskum fræðum',
  'https://handrit.is/manuscript/view/en/AM04-0738', 'Fria att använda och återpublicera (besked från institutet 2026)', 1);
INSERT INTO manuscript (id, shelfmark, name, date, source_id, image_url) VALUES (
  'AM738', 'AM 738 4to', 'Edda oblongata', '1680', 'handrit-am738', 'https://myndir.handrit.is/file/Handrit.is/AM%20738%204to/{n}/SECONDARY_DISPLAY');
INSERT INTO folio (manuscript_id, name, sort, image_path, photo, text_x, text_y, text_w, text_h) VALUES
  ('AM738', '16r', 1, 'img/AM738/16r.jpg', 42, 0.165, 0.035, 0.50, 0.845),
  ('AM738', '16v', 2, 'img/AM738/16v.jpg', 43, 0.355, 0.06, 0.48, 0.79);
INSERT INTO stanza_page (work_id, number, folio_id, y0, y1)
  SELECT 'sigrdrifumal', v.number, f.id, v.y0, v.y1
  FROM (
    SELECT 30 AS number, '16r' AS folio, 0.408 AS y0, 0.497 AS y1
    UNION ALL SELECT 31, '16r', 0.5035, 0.557
    UNION ALL SELECT 32, '16r', 0.5586, 0.637
    UNION ALL SELECT 33, '16r', 0.637, 0.7265
    UNION ALL SELECT 34, '16r', 0.7265, 0.7966
    UNION ALL SELECT 35, '16r', 0.799, 0.879
    UNION ALL SELECT 35, '16v', 0.065, 0.10
    UNION ALL SELECT 36, '16v', 0.09, 0.168
    UNION ALL SELECT 37, '16v', 0.173, 0.243
  ) v JOIN folio f ON f.manuscript_id = 'AM738' AND f.name = v.folio;

-- Villkoren för bilderna från handrit.is är desamma för alla handskrifter och översätts mönstervis (sourceText i js/i18n.js).
DELETE FROM ui_text WHERE key = 'source.handrit.license';
INSERT INTO ui_text (key, lang, text) VALUES
  ('license.handritFree', 'sv', 'Fria att använda och återpublicera (besked från institutet 2026)'),
  ('license.handritFree', 'da', 'Frie at bruge og genudgive (meddelelse fra instituttet 2026)'),
  ('license.handritFree', 'no', 'Frie å bruke og publisere på nytt (melding fra instituttet 2026)'),
  ('license.handritFree', 'en', 'Free to use and republish (statement from the institute, 2026)'),
  ('license.handritFree', 'is', 'Öllum frjálsar til afnota og endurbirtingar (svar frá stofnuninni 2026)'),
  ('license.handritFree', 'fo', 'Frítt at nýta og endurútgeva (svar frá stovninum 2026)');

-- Bildlagret är inte längre bundet till Codex Regius; handskriftens namn visas i strofens rubrik.
UPDATE layer_catalog SET label_sv = 'Manuskriptbild' WHERE layer = 'image';
UPDATE ui_text SET text = 'Fotografi av handskriftens blad' WHERE key = 'layerDesc.image' AND lang = 'sv';
UPDATE ui_text SET text = 'Fotografi af håndskriftens blad' WHERE key = 'layerDesc.image' AND lang = 'da';
UPDATE ui_text SET text = 'Fotografi av håndskriftens blad' WHERE key = 'layerDesc.image' AND lang = 'no';
UPDATE ui_text SET text = 'Photograph of the manuscript leaf' WHERE key = 'layerDesc.image' AND lang = 'en';
UPDATE ui_text SET text = 'Ljósmynd af blaði handritsins' WHERE key = 'layerDesc.image' AND lang = 'is';
UPDATE ui_text SET text = 'Mynd av blaðnum í handritinum' WHERE key = 'layerDesc.image' AND lang = 'fo';
