// För in granskarnas ändringsförslag (TSV exporterad från /granska) i databasen.
// Användning: node tools/apply-review.mjs <granskning.tsv> [fler.tsv …] [--write]
// Utan --write visas bara vad som skulle ändras (allt körs och rullas sedan tillbaka). Med --write tas
// först en säkerhetskopia. Poster som inte kan föras in automatiskt listas, t.ex. ändringar i härledda
// lager (etymologiskt ord för ord, färöiskt ord för ord), vars källa är släktorden och ordlistan per uppslagsord.
import { readFileSync } from 'node:fs';
import { parseTsv } from '../js/tsv.js';
import { openDb, query } from './lib/content-db.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const files = args.filter(a => !a.startsWith('--'));
if (!files.length) {
  console.error('Användning: node tools/apply-review.mjs <granskning.tsv> [--write]');
  process.exit(1);
}

const db = openDb({ write: true, label: 'fore-apply-review', backup: write });
const { all, one } = query(db);

const applied = [];
const manual = [];
const notes = []; // införda ändringar som bör kontrolleras
const comments = [];
const where = r => `${r.work || 'havamal'} ${r.lang} ${r.layer} ${r.stanza}${+r.line ? ':' + r.line : ''}`;
const stanzaOf = r => one('SELECT id FROM stanza WHERE work_id = ? AND number = ?', r.work || 'havamal', Number(r.stanza))?.id;
const DERIVED = { etym: 'släktorden (lemma_cognate) per uppslagsord', old: 'reglerna i tools/lib/historical.mjs och reconstruct.mjs' };

// Ord för ord (sv, da, no, en): en glosa per ord i versraden; omkväden ändras i alla förekomster.
function applyWfw(r, sid) {
  const line = one('SELECT id, refrain_id, refrain_line FROM line WHERE stanza_id = ? AND line_no = ?', sid, Number(r.line));
  if (!line) return `raden finns inte`;
  const words = r.suggestion.trim().split(/\s+/);
  const lines = line.refrain_id
    ? all('SELECT id FROM line WHERE refrain_id = ? AND refrain_line = ?', line.refrain_id, line.refrain_line)
    : [line];
  for (const l of lines) {
    const toks = all('SELECT id FROM token WHERE line_id = ? ORDER BY pos', l.id);
    if (toks.length !== words.length) return `förslaget har ${words.length} ord, raden har ${toks.length}: ${r.suggestion}`;
    const up = db.prepare('INSERT INTO token_gloss (token_id, lang, gloss) VALUES (?, ?, ?) ON CONFLICT(token_id, lang) DO UPDATE SET gloss = excluded.gloss');
    toks.forEach((t, i) => up.run(t.id, r.lang, words[i].replace(/_/g, ' ')));
  }
  if (lines.length > 1) notes.push(`${where(r)} – raden är omkvädet ${line.refrain_id}; ändringen gäller alla ${lines.length} förekomster`);
  return null;
}

// Rad för rad: texten har en rad per versrad i formen "översättning ¦ förklaring".
function applyLines(r, sid) {
  const row = one("SELECT rowid, text FROM stanza_text WHERE stanza_id = ? AND lang = ? AND layer = 'lines' AND derived = 0", sid, r.lang);
  if (!row) return 'lagret finns inte för strofen';
  const L = row.text.split('\n');
  const i = Number(r.line) - 1;
  if (!L[i]) return `rad ${r.line} finns inte`;
  const [ety, exp = ''] = L[i].split(' ¦ ');
  L[i] = `${r.suggestion?.trim() || ety} ¦ ${(r.suggestion_exp?.trim() || exp).replace(/\s*\n\s*/g, ' ')}`;
  db.prepare('UPDATE stanza_text SET text = ? WHERE rowid = ?').run(L.join('\n'), row.rowid);
  return null;
}

// Övriga lager: hela texten ersätts (den rad vars text är originalet om lagret har flera källor).
function applyText(r, sid) {
  const rows = all('SELECT rowid, text FROM stanza_text WHERE stanza_id = ? AND lang = ? AND layer = ? AND derived = 0', sid, r.lang, r.layer);
  const row = rows.length === 1 ? rows[0] : rows.find(x => x.text.trim() === (r.original ?? '').trim());
  if (!row) return rows.length ? 'flera källor och ingen med originaltexten' : 'lagret finns inte för strofen';
  const text = r.layer === 'literal' || r.layer === 'explain' ? r.suggestion.trim().replace(/\s*\n\s*/g, ' ') : r.suggestion.trim();
  db.prepare('UPDATE stanza_text SET text = ? WHERE rowid = ?').run(text, row.rowid);
  return null;
}

db.exec('BEGIN');
for (const file of files) {
  for (const r of parseTsv(readFileSync(file, 'utf8'))) {
    if (r.comment?.trim()) comments.push(`${r.reviewer || '?'} · ${where(r)} – ${r.comment.trim()}`);
    if (r.status !== 'edit') continue;
    const changed = (r.suggestion ?? '').trim() !== (r.original ?? '').trim() || (r.suggestion_exp ?? '').trim() !== (r.original_exp ?? '').trim();
    if (!changed) continue;
    const sid = stanzaOf(r);
    let err;
    if (!sid) err = 'strofen finns inte';
    else if (r.layer === 'wfw' && r.lang === 'fo')
      err = `färöiska glosor kommer ur ordlistan per uppslagsord (lemma_gloss, lang 'fo'). Förslag: ${r.suggestion} (uppslagsord: ${r.lemmas})`;
    else if (DERIVED[r.layer]) err = `lagret är härlett ur ${DERIVED[r.layer]}. Förslag: ${r.suggestion}`;
    else if (r.layer === 'wfw') err = applyWfw(r, sid);
    else if (r.layer === 'lines') err = applyLines(r, sid);
    else err = applyText(r, sid);
    if (err) manual.push(`${where(r)} – ${err}`);
    else applied.push(`${where(r)} (${r.reviewer || '?'})`);
  }
}
db.exec(write ? 'COMMIT' : 'ROLLBACK');
db.close();

console.log(`${write ? 'Infört' : 'Skulle föras in (kör med --write)'}: ${applied.length}`);
for (const a of applied) console.log('  ' + a);
if (manual.length) {
  console.log(`\nMåste föras in för hand: ${manual.length}`);
  for (const m of manual) console.log('  ' + m);
}
if (notes.length) {
  console.log(`\nKontrollera: ${notes.length}`);
  for (const n of notes) console.log('  ' + n);
}
if (comments.length) {
  console.log(`\nKommentarer: ${comments.length}`);
  for (const c of comments) console.log('  ' + c);
}
if (write && applied.length) console.log('\nKör nu: node tools/derive.mjs');
