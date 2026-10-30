// För in en dikts innehåll från filer i strofformatet (se tools/lib/content-formats.mjs) i databasen:
// uppslagsord med släktord och glosor, versrader med ord, uppslagsord, böjning och glosor, och textlager.
// En strof med versrader i filen ersätter strofens versrader och ord; ett textlager ersätter samma lager
// (språk, lager och källa) för strofen. Filerna är bara indata – innehållet finns sedan i databasen.
//
// Användning: node tools/import-stanzas.mjs <fil.txt> [fler.txt …] [--write]
//   Utan --write kontrolleras filerna mot databasen (allt körs och rullas sedan tillbaka).
//   Kör sedan node tools/derive.mjs och node tools/check-content.mjs.
import { parseStanzaFile } from './lib/content-formats.mjs';
import { openDb, query, findLemma } from './lib/content-db.mjs';
import { args } from './lib/cli.mjs';

const write = args.includes('--write');
const files = args.filter(a => !a.startsWith('--'));
if (!files.length) {
  console.error('Användning: node tools/import-stanzas.mjs <fil.txt> [fler.txt …] [--write]');
  process.exit(1);
}

const db = openDb({ write: true, label: 'fore-import-stanzas', backup: write });
const { all, one } = query(db);
const errors = [];
const warnings = [];
const count = { lemmas: 0, stanzas: 0, lines: 0, tokens: 0, texts: 0 };

// Böjningskoder: varje del ska vara en känd kod (gränssnittstexten morph.<kod>) eller person + numerus.
const MORPH = new Set(all("SELECT substr(key, 7) AS k FROM ui_text WHERE lang = 'sv' AND key LIKE 'morph.%'").map(r => r.k));
const badMorph = code => code.split('.').find(p => !MORPH.has(p) && !/^[123](sg|du|pl)$/.test(p));
const COG_LANGS = ['sv', 'da', 'no', 'en', 'fo'];
const LAYERS = new Set(all('SELECT code FROM layer_type').map(r => r.code));

// Lägger upp ett uppslagsord som inte finns (huvudord[~homonym].ordklass); homonymer får nästa nummer.
function createLemma(key) {
  const i = key.lastIndexOf('.');
  const [head, sense = null] = key.slice(0, i).split('~');
  const word = head.replace(/_/g, ' ');
  const pos = key.slice(i + 1) || null;
  const homonym = sense ? (one('SELECT max(homonym) AS h FROM lemma WHERE headword_norm = ? AND pos IS ?', word, pos)?.h ?? 0) + 1 : null;
  return one('INSERT INTO lemma (headword_norm, pos, sense, homonym) VALUES (?, ?, ?, ?) RETURNING id', word, pos, sense, homonym).id;
}

function importLemma(l, where) {
  let { id, error, newSense } = findLemma(db, l.key);
  if (!id) {
    if (!error.startsWith('okänt') && !newSense) return errors.push(`${where}: ${error}`);
    id = createLemma(l.key);
    count.lemmas++;
    const missing = [...COG_LANGS.filter(x => !l.cog[x]), ...['fo', 'en-old'].filter(x => !l.gloss[x]).map(x => `gloss ${x}`)];
    if (missing.length) warnings.push(`${where}: nytt uppslagsord ${l.key} saknar ${missing.join(', ')}`);
  }
  // Ett äldre släktord anges bara när det inte finns något i dag, så ett nytt nutida släktord ersätter det.
  const upCog = db.prepare(
    `INSERT INTO lemma_cognate (lemma_id, lang, word, note) VALUES (?, ?, ?, ?) ON CONFLICT(lemma_id, lang) DO UPDATE SET word = excluded.word, note = excluded.note,
       hist_word = iif(excluded.word IS NULL, hist_word, NULL), hist_period = iif(excluded.word IS NULL, hist_period, NULL), hist_source = iif(excluded.word IS NULL, hist_source, NULL)`,
  );
  for (const [lang, c] of Object.entries(l.cog)) upCog.run(id, lang, c.word, c.note);
  const upGloss = db.prepare('INSERT INTO lemma_gloss (lemma_id, lang, gloss) VALUES (?, ?, ?) ON CONFLICT(lemma_id, lang) DO UPDATE SET gloss = excluded.gloss');
  for (const [lang, g] of Object.entries(l.gloss)) upGloss.run(id, lang, g);
  for (const v of l.variants) db.prepare('INSERT OR IGNORE INTO lemma_variant (lemma_id, variant) VALUES (?, ?)').run(id, v);
  for (const th of l.themes) {
    if (!one('SELECT 1 FROM theme WHERE id = ?', th)) errors.push(`${where}: okänt tema ${th}`);
    else db.prepare('INSERT OR IGNORE INTO theme_lemma (theme_id, lemma_id) VALUES (?, ?)').run(th, id);
  }
  if (l.note) db.prepare('UPDATE lemma SET note = ? WHERE id = ?').run(l.note, id);
}

// Sammansatta ords delar kopplas när alla uppslagsord i filen finns, så att ordningen i filen inte spelar roll.
function importParts(l, where) {
  const { id } = findLemma(db, l.key);
  if (!id || !l.parts.length) return;
  db.prepare('DELETE FROM lemma_part WHERE lemma_id = ?').run(id);
  for (const p of l.parts) {
    const part = findLemma(db, p.key);
    if (!part.id) errors.push(`${where}: del ${p.no} av ${l.key}: ${part.error}`);
    else db.prepare('INSERT INTO lemma_part (lemma_id, part_no, part_lemma_id, form, morph) VALUES (?, ?, ?, ?, ?)').run(id, p.no, part.id, p.form, p.morph);
  }
}

function importStanza(doc, st, where) {
  const sid = one('SELECT id FROM stanza WHERE work_id = ? AND number = ?', doc.work, st.number)?.id;
  if (!sid) return errors.push(`${where}: strofen finns inte i ${doc.work}`);
  count.stanzas++;
  if (st.lines.length) {
    db.prepare('DELETE FROM line WHERE stanza_id = ?').run(sid); // ord och glosor följer med (ON DELETE CASCADE)
    db.prepare('UPDATE stanza SET gloss_source_id = ?, gloss_status = ? WHERE id = ?').run(doc.source, doc.status, sid);
    const insLine = db.prepare('INSERT INTO line (stanza_id, line_no, norm, refrain_id, refrain_line) VALUES (?, ?, ?, ?, ?) RETURNING id');
    const insTok = db.prepare('INSERT INTO token (line_id, pos, surface, norm, lemma_id, morph) VALUES (?, ?, ?, ?, ?, ?) RETURNING id');
    const insGloss = db.prepare('INSERT INTO token_gloss (token_id, lang, gloss) VALUES (?, ?, ?)');
    st.lines.forEach((l, i) => {
      const lineId = insLine.get(sid, i + 1, l.text, l.ref?.id ?? null, l.ref?.line ?? null).id;
      count.lines++;
      l.words.forEach((w, j) => {
        const lemma = findLemma(db, l.lem[j]);
        if (!lemma.id) errors.push(`${where}:${i + 1} ${w.bare}: ${lemma.error}`);
        const morph = l.mor[j] === '-' ? null : l.mor[j];
        const bad = morph && badMorph(morph);
        if (bad) errors.push(`${where}:${i + 1} ${w.bare}: okänd böjningskod "${bad}" i ${morph}`);
        const tok = insTok.get(lineId, j + 1, w.surface, w.bare, lemma.id ?? null, morph).id;
        for (const lang of ['sv', 'da', 'no', 'en']) insGloss.run(tok, lang, l[lang][j].replace(/_/g, ' '));
        count.tokens++;
      });
    });
  }
  for (const tx of st.texts) {
    const source = tx.source ?? doc.source;
    if (!one('SELECT 1 FROM layer_catalog WHERE lang = ? AND layer = ?', tx.lang, tx.layer)) {
      errors.push(`${where}: okänt lager ${tx.lang} ${tx.layer}`);
      continue;
    }
    if (!tx.text) warnings.push(`${where}: lagret ${tx.lang} ${tx.layer} är tomt`);
    db.prepare('DELETE FROM stanza_text WHERE stanza_id = ? AND lang = ? AND layer = ? AND source_id = ? AND derived = 0').run(sid, tx.lang, tx.layer, source);
    db.prepare('INSERT INTO stanza_text (stanza_id, lang, layer, source_id, status, text) VALUES (?, ?, ?, ?, ?, ?)').run(sid, tx.lang, tx.layer, source, doc.status, tx.text);
    count.texts++;
  }
}

db.exec('BEGIN');
for (const file of files) {
  let doc;
  try {
    doc = parseStanzaFile(file, LAYERS);
  } catch (e) {
    errors.push(e.message);
    continue;
  }
  if (!one('SELECT 1 FROM work WHERE id = ?', doc.work)) {
    errors.push(`${file}: verket ${doc.work} finns inte`);
    continue;
  }
  for (const r of doc.refrains) db.prepare('INSERT OR IGNORE INTO refrain (id, work_id, note) VALUES (?, ?, ?)').run(r.id, doc.work, r.note);
  for (const l of doc.lemmas) importLemma(l, `${file} @lemma ${l.key}`);
  for (const l of doc.lemmas) importParts(l, `${file} @lemma ${l.key}`);
  for (const st of doc.stanzas) importStanza(doc, st, `${file} § ${st.number}`);
}
const ok = !errors.length;
db.exec(write && ok ? 'COMMIT' : 'ROLLBACK');
db.close();

for (const w of warnings) console.log(`varning: ${w}`);
for (const e of errors) console.log(`FEL: ${e}`);
const summary = `${count.stanzas} strofer, ${count.lines} versrader, ${count.tokens} ord, ${count.texts} textlager, ${count.lemmas} nya uppslagsord`;
if (!ok) console.log(`\nInget infört (${errors.length} fel). Kontrollerat: ${summary}.`);
else console.log(`\n${write ? 'Infört' : 'Kontrollerat (kör med --write för att föra in)'}: ${summary}.${write ? '\nKör nu: node tools/derive.mjs' : ''}`);
process.exitCode = ok ? 0 : 1;
