// Skriver källtabellerna (allt som inte är härlett) som läsbar SQL till db/innehall.sql: en
// säkerhetskopia i textform som går att jämföra mellan versioner och läsa in i en ny databas.
// Användning: node tools/export-content.mjs [utfil]
//   Återställning: node tools/import-content.mjs db/innehall.sql
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { openDb } from './lib/content-db.mjs';
import { APP } from '../js/app-info.js';

// Tabellerna i den ordning de kan läsas in (främmande nycklar), med villkor för källrader.
const CONTENT_TABLES = [
  ['meta'], ['language'], ['layer_type'], ['layer_catalog'], ['work'], ['work_text'],
  ['source'], ['source_layer'], ['source_map'], ['stanza_group'], ['group_text'],
  ['manuscript'], ['folio'], ['folio_range'], ['stanza_page'], ['stanza'], ['refrain'], ['line'],
  ['lemma'], ['lemma_variant'], ['lemma_part'], ['lemma_part_note'], ['lemma_gloss'], ['lemma_cognate'],
  ['token'], ['token_gloss', "lang IN ('sv', 'da', 'no', 'en')"], ['paradigm'], ['paradigm_form'],
  ['stanza_text', 'derived = 0'], ['theme'], ['theme_text'], ['stanza_theme', 'derived = 0'], ['theme_lemma'], ['recording'],
  ['entity'], ['entity_text'], ['entity_lemma'],
  ['ui_language'], ['ui_text'], ['layer_preset'], ['layer_preset_item'], ['pronunciation_sound'],
];
// Härledda kolumner i källtabeller (räknas fram igen av derive.mjs).
const DERIVED_COLUMNS = { lemma: ['zoega_text'], stanza: ['folio_id', 'folio_end_id'] };

const quote = v => (v == null ? 'NULL' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

const out = process.argv[2] ?? join(ROOT, 'db', 'innehall.sql');
const db = openDb();
const parts = [`-- ${APP.name}: innehållet (källtabellerna i ${APP.dbFile}), skrivet av tools/export-content.mjs.`, `-- ${new Date().toISOString()}`, 'BEGIN;'];
let rows = 0;
for (const [table, where] of CONTENT_TABLES) {
  // Beräknade kolumner (hidden 2/3) och härledda kolumner tas inte med.
  const cols = db.prepare(`PRAGMA table_xinfo(${table})`).all().filter(c => !c.hidden && !(DERIVED_COLUMNS[table] ?? []).includes(c.name)).map(c => c.name);
  const order = db.prepare(`PRAGMA table_info(${table})`).all().filter(c => c.pk).map(c => c.name).join(', ') || 'rowid';
  parts.push('', `-- ${table}`);
  for (const r of db.prepare(`SELECT ${cols.join(', ')} FROM ${table}${where ? ` WHERE ${where}` : ''} ORDER BY ${order}`).all()) {
    parts.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(c => quote(r[c])).join(', ')});`);
    rows++;
  }
}
parts.push('COMMIT;', '');
writeFileSync(out, parts.join('\n'));
console.log(`Skrev ${rows} rader till ${out}`);
