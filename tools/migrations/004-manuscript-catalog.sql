-- Schemaversion 4: länk till handskriftens post i en katalog med färgbilder (t.ex. handrit.is).
ALTER TABLE manuscript ADD COLUMN catalog_url TEXT;
UPDATE manuscript SET catalog_url = 'https://handrit.is/manuscript/view/en/GKS04-2365' WHERE id = 'GKS2365';
