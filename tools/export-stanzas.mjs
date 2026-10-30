// Skriver ut strofer ur databasen i strofformatet (se tools/lib/content-formats.mjs), så att de kan
// redigeras som text och föras in igen med import-stanzas.mjs, eller användas som förebild för nya dikter.
// Användning: node tools/export-stanzas.mjs --work <verk> [--stanzas 1-10] [--layers sv:literal,is:modern]
//   Utan --layers skrivs alla textlager som verktygen inte räknar fram (utom källornas texter).
import { openDb, query, lemmaKeyOf } from './lib/content-db.mjs';
import { option } from './lib/cli.mjs';

const work = option('--work');
if (!work) {
  console.error('Användning: node tools/export-stanzas.mjs --work <verk> [--stanzas 1-10] [--layers sv:literal,is:modern]');
  process.exit(1);
}
const [a, b] = (option('--stanzas') ?? '1-9999').split('-').map(Number);
const layers = option('--layers')?.split(',');
const { all } = query(openDb());

const out = [`@work ${work}`];
for (const r of all('SELECT DISTINCT refrain_id AS id FROM line l JOIN stanza s ON s.id = l.stanza_id WHERE s.work_id = ? AND refrain_id IS NOT NULL', work))
  out.push(`@refrain ${r.id}`);

for (const s of all('SELECT id, number FROM stanza WHERE work_id = ? AND number BETWEEN ? AND ? ORDER BY number', work, a, b ?? a)) {
  out.push('', `§ ${s.number}`);
  for (const l of all('SELECT id, norm, refrain_id, refrain_line FROM line WHERE stanza_id = ? ORDER BY line_no', s.id)) {
    const toks = all(
      `SELECT t.id, t.morph, le.headword_norm, le.sense, le.pos FROM token t LEFT JOIN lemma le ON le.id = t.lemma_id
       WHERE t.line_id = ? ORDER BY t.pos`,
      l.id,
    );
    const gloss = lang => toks.map(t => (all('SELECT gloss FROM token_gloss WHERE token_id = ? AND lang = ?', t.id, lang)[0]?.gloss ?? '?').replace(/ /g, '_'));
    out.push(`= ${l.norm}`);
    for (const lang of ['sv', 'da', 'no', 'en']) out.push(`${lang} ${gloss(lang).join(' ')}`);
    out.push(`lem ${toks.map(t => (t.headword_norm ? lemmaKeyOf(t) : '?')).join(' ')}`);
    out.push(`mor ${toks.map(t => t.morph ?? '-').join(' ')}`);
    if (l.refrain_id) out.push(`ref ${l.refrain_id} ${l.refrain_line}`);
  }
  const texts = all(
    `SELECT t.lang, t.layer, t.source_id, t.text, c.sort FROM stanza_text t JOIN layer_catalog c ON c.lang = t.lang AND c.layer = t.layer
     JOIN source src ON src.id = t.source_id
     WHERE t.stanza_id = ? AND t.derived = 0 AND (src.parser IS NULL OR src.parser = '') ORDER BY c.sort, t.lang`,
    s.id,
  ).filter(t => !layers || layers.includes(`${t.lang}:${t.layer}`));
  for (const t of texts) {
    const head = `[${t.lang} ${t.layer}${t.source_id === 'ai' ? '' : ` ${t.source_id}`}]`;
    out.push(t.text.includes('\n') ? `${head}\n${t.text}` : `${head} ${t.text}`);
  }
}
console.log(out.join('\n'));
