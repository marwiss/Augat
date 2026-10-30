// Täckningsrapport: vilka lager finns för hur många strofer, per verk.
// Användning: node tools/validate.mjs [--require lang:layer,lang:layer …]
//   --require gör att skriptet avslutas med felkod om något av lagren saknas för någon strof.
import { openDb } from './lib/content-db.mjs';
import { option } from './lib/cli.mjs';

const db = openDb();
const required = option('--require')?.split(',') ?? [];

let failed = false;
const works = db.prepare('SELECT id, stanza_count FROM work WHERE stanza_count IS NOT NULL ORDER BY sort').all();
const catalog = db.prepare('SELECT lang, layer, label_sv, computed FROM layer_catalog ORDER BY sort').all();
// Översättarens/utgivarens namn per verk (source.short), t.ex. 'Brate 1913'.
const creditOf = db.prepare(
  `SELECT group_concat(DISTINCT src.short) AS c FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id JOIN source src ON src.id = t.source_id
   WHERE s.work_id = ? AND t.lang = ? AND t.layer = ? AND src.short IS NOT NULL`,
);

for (const w of works) {
  console.log(`\n${w.id} (${w.stanza_count} strofer)`);
  const missingFor = db.prepare(
    `SELECT s.number FROM stanza s WHERE s.work_id = ? AND NOT EXISTS
       (SELECT 1 FROM stanza_text t WHERE t.stanza_id = s.id AND t.lang = ? AND t.layer = ?)
     ORDER BY s.number`,
  );
  const noLines = db.prepare('SELECT s.number FROM stanza s WHERE s.work_id = ? AND NOT EXISTS (SELECT 1 FROM line WHERE stanza_id = s.id) ORDER BY s.number');
  for (const l of catalog) {
    if (l.layer === 'image' || l.layer === 'runes') continue;
    // Uttal och versmått beräknas i klienten ur versraderna: täckta där strofen har glosade rader.
    const missing = ['ipa', 'meter'].includes(l.layer)
      ? noLines.all(w.id).map(r => r.number)
      : missingFor.all(w.id, l.lang, l.layer).map(r => r.number);
    const have = w.stanza_count - missing.length;
    const pct = Math.round((100 * have) / w.stanza_count);
    const bar = '█'.repeat(Math.round(pct / 5)).padEnd(20, '·');
    let note = '';
    if (missing.length && have) note = missing.length <= 12 ? ` saknas: ${missing.join(', ')}` : ` saknas: ${missing.length} st`;
    const credit = creditOf.get(w.id, l.lang, l.layer)?.c;
    console.log(`  ${bar} ${String(pct).padStart(3)} %  ${l.label_sv}${credit ? ` (${credit.replace(/,/g, ', ')})` : ''}${note}`);
    if (required.includes(`${l.lang}:${l.layer}`) && missing.length) failed = true;
  }
  // Historiska språkformer: andel ord i texten vars uppslagsord är belagt i en källa
  // (Söderwall, Wiktionary, Rundata) och inte bara härlett med regler.
  const hist = db.prepare(
    `SELECT h.lang, sum(h.source <> 'regel') AS belagda, count(*) AS alla, group_concat(DISTINCT h.source) AS kallor
     FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
     JOIN lemma_historic h ON h.lemma_id = t.lemma_id WHERE s.work_id = ? GROUP BY h.lang ORDER BY h.lang`,
  ).all(w.id);
  if (hist.length) {
    console.log('  Historiska språkformer – ord med belagt uppslagsord:');
    for (const r of hist) console.log(`    ${r.lang.padEnd(8)} ${String(Math.round((100 * r.belagda) / r.alla)).padStart(3)} %  (${r.kallor.split(',').filter(k => k !== 'regel').join(', ') || 'bara regler'})`);
  }
  const noFolio = db.prepare('SELECT count(*) AS n FROM stanza WHERE work_id = ? AND folio_id IS NULL').get(w.id).n;
  console.log(`  Manuskriptbild: ${w.stanza_count - noFolio}/${w.stanza_count} strofer kopplade till ett blad`);
  const noGroupText = db
    .prepare(
      `SELECT g.id FROM stanza_group g WHERE g.work_id = ? AND NOT EXISTS
         (SELECT 1 FROM group_text t WHERE t.group_id = g.id AND t.lang = 'sv')`,
    )
    .all(w.id);
  if (noGroupText.length) console.log(`  Grupper utan svensk beskrivning: ${noGroupText.map(g => g.id).join(', ')}`);
}

// Strukturkontroller
const orphans = db.prepare('SELECT count(*) AS n FROM stanza_text t LEFT JOIN stanza s ON s.id = t.stanza_id WHERE s.id IS NULL').get().n;
const ftsRows = db.prepare('SELECT count(*) AS n FROM search_fts').get().n;
const textRows = db.prepare('SELECT count(*) AS n FROM stanza_text').get().n;
console.log(`\nKontroller: ${orphans ? `✗ ${orphans} texter utan strof` : '✓ alla texter hör till en strof'}; ` +
  `${ftsRows === textRows ? '✓' : '✗'} sökindex ${ftsRows}/${textRows}`);
if (orphans || ftsRows !== textRows) failed = true;

process.exit(failed ? 1 : 0);
