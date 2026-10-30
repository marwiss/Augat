// Föreslår glosor för nya strofer utifrån glosorna som redan finns i databasen, så att samma ord inte
// behöver glossas från början igen. Varje känd ordform får sitt vanligaste uppslagsord, sin böjning och
// sina glosor (föregående ord väger in); okända ord får ?. Förslagen skrivs till databasen som strofens
// glosor med status 'förslag' (stanza.gloss_status), med andra möjliga analyser i token.note, och granskas
// sedan i appens granskningsvy (/granska, ord för ord) eller direkt i databasen.
//
// Användning:
//   node tools/suggest-gloss.mjs --work <verk> --text <text.stanzas.txt> [--write]
//   node tools/suggest-gloss.mjs --work <verk> --source <källa> [--stanzas 1-10] [--write]
//       Texten tas ur en fil i blockformat (§ N följt av versraderna) eller ur en källas normaliserade
//       text i databasen (stanza_text, lang non, layer norm). Strofer som redan har glosor hoppas över.
//       Utan --write skrivs förslagen bara ut.
//   node tools/suggest-gloss.mjs --eval <verk>
//       Provar metoden på ett färdigt verk med bara de andra verkens glosor som underlag.
import { parseStanzas, tokenize } from './lib/content-formats.mjs';
import { openDb, transaction, lemmaKeyOf, findLemma, query } from './lib/content-db.mjs';
import { args, option } from './lib/cli.mjs';

const LANGS = ['sv', 'da', 'no', 'en'];
const write = args.includes('--write');
const db = openDb({ write, label: 'fore-suggest-gloss' });
const { all } = query(db);

// Två nycklar per ordform: exakt (gemener) och lös (utan accenter och med utgåvornas varianter
// ǫ/ö/ø, ę/e, œ/æ sammanslagna), så att t.ex. Finnur Jónssons stavning hittar Bugges.
const exact = w => w.toLowerCase();
const loose = w => exact(w).replace(/[ǫøœ]/g, 'ö').replace(/ę/g, 'e').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ö/g, 'o').replace(/æ/g, 'ae');

// Homonymer: alla registrerade per huvudord och ordklass, för kommentaren till granskaren.
const homonyms = new Map();
for (const r of all('SELECT headword_norm, pos, sense, homonym_note FROM lemma WHERE sense IS NOT NULL ORDER BY homonym')) {
  const k = `${r.headword_norm}.${r.pos}`;
  homonyms.set(k, [...(homonyms.get(k) ?? []), `${lemmaKeyOf(r)}${r.homonym_note ? ` (${r.homonym_note})` : ''}`]);
}

// Index ur databasens glosor: ordform -> möjliga analyser med antal belägg; ordpar -> analyser.
function buildIndex(excludeWork) {
  const idx = { exact: new Map(), loose: new Map(), pair: new Map() };
  const add = (map, key, a) => {
    if (!map.has(key)) map.set(key, new Map());
    const m = map.get(key);
    const id = JSON.stringify(a);
    m.set(id, { ...a, n: (m.get(id)?.n ?? 0) + 1 });
  };
  const rows = all(
    `SELECT l.id AS line_id, t.norm, t.morph, le.headword_norm, le.pos, le.sense,
            max(CASE g.lang WHEN 'sv' THEN g.gloss END) AS sv, max(CASE g.lang WHEN 'da' THEN g.gloss END) AS da,
            max(CASE g.lang WHEN 'no' THEN g.gloss END) AS no, max(CASE g.lang WHEN 'en' THEN g.gloss END) AS en
     FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
     JOIN lemma le ON le.id = t.lemma_id LEFT JOIN token_gloss g ON g.token_id = t.id
     WHERE s.work_id IS NOT ? AND coalesce(s.gloss_status, '') <> 'förslag'
     GROUP BY t.id ORDER BY l.id, t.pos`,
    excludeWork ?? null,
  );
  let prev = { line_id: null, norm: '' };
  for (const r of rows) {
    const a = { lem: lemmaKeyOf(r), mor: r.morph ?? '-', ...Object.fromEntries(LANGS.map(l => [l, (r[l] ?? '?').replace(/ /g, '_')])) };
    add(idx.exact, exact(r.norm), a);
    add(idx.loose, loose(r.norm), a);
    add(idx.pair, `${prev.line_id === r.line_id ? loose(prev.norm) : ''} ${loose(r.norm)}`, a);
    prev = r;
  }
  return idx;
}

// Analyser för ett ord, bäst först. Finns formen inte alls gissas uppslagsordet från en känd form med
// samma stam (minst fyra gemensamma bokstäver i början, högst tre olika i slutet); böjningen blir då ?.
function candidates(idx, word, prev = '') {
  const m = idx.exact.get(exact(word)) ?? idx.loose.get(loose(word));
  if (m) {
    const pair = idx.pair.get(`${loose(prev)} ${loose(word)}`);
    const score = a => (pair?.get(JSON.stringify({ lem: a.lem, mor: a.mor, ...Object.fromEntries(LANGS.map(l => [l, a[l]])) }))?.n ?? 0) * 1000 + a.n;
    return [...m.values()].sort((a, b) => score(b) - score(a));
  }
  const w = loose(word);
  let best = null;
  for (const [form, analyses] of idx.loose) {
    let p = 0;
    while (p < w.length && w[p] === form[p]) p++;
    if (p < 4 || w.length - p > 3 || form.length - p > 3) continue;
    for (const a of analyses.values()) if (!best || p > best.p || (p === best.p && a.n > best.a.n)) best = { p, a, form };
  }
  return best ? [{ ...best.a, mor: '?', guess: best.form }] : [];
}

// Förslag för en versrad: per ord bästa analysen och en anteckning till granskaren.
function suggestLine(idx, text) {
  const tokens = tokenize(text);
  return tokens.map((t, i) => {
    const c = candidates(idx, t.bare, tokens[i - 1]?.bare);
    const best = c[0];
    const notes = [];
    if (!best) notes.push('okänt ord');
    else if (best.guess) notes.push(`uppslagsordet gissat från formen ${best.guess} – kontrollera glosorna och fyll i böjningen`);
    else {
      // Andra analyser (annat uppslagsord eller annan böjning); äldre glosor utan böjning räknas inte.
      const seen = new Set([`${best.lem} ${best.mor}`]);
      const others = c.filter(x => !(x.lem === best.lem && x.mor === '-') && !seen.has(`${x.lem} ${x.mor}`) && seen.add(`${x.lem} ${x.mor}`)).slice(0, 3);
      if (others.length) notes.push(`också ${others.map(x => `${x.lem} ${x.mor} '${x.sv}' (${x.n}×)`).join(' | ')}`);
    }
    const base = best?.lem.replace(/~[^.]*/, '');
    if (best && base !== best.lem) notes.push(`homonym – välj ${homonyms.get(base)?.join(' eller ')}`);
    return { surface: t.surface, bare: t.bare, best, note: notes.join('; ') || null };
  });
}

if (option('--eval')) {
  const work = option('--eval');
  const idx = buildIndex(work);
  const s = { total: 0, known: 0, lem: 0, mor: 0, sv: 0, guess: 0, guessLem: 0 };
  const lines = all('SELECT l.id, l.norm FROM line l JOIN stanza s ON s.id = l.stanza_id WHERE s.work_id = ? ORDER BY s.number, l.line_no', work);
  const toks = db.prepare(
    `SELECT t.morph, le.headword_norm, le.pos, le.sense, g.gloss AS sv FROM token t JOIN lemma le ON le.id = t.lemma_id
     LEFT JOIN token_gloss g ON g.token_id = t.id AND g.lang = 'sv' WHERE t.line_id = ? ORDER BY t.pos`,
  );
  for (const line of lines) {
    const real = toks.all(line.id);
    suggestLine(idx, line.norm).forEach(({ best }, i) => {
      s.total++;
      if (!best || !real[i]) return;
      const right = best.lem === lemmaKeyOf(real[i]);
      if (best.guess) return s.guess++, right && s.guessLem++;
      s.known++;
      if (right) s.lem++;
      if (best.mor === (real[i].morph ?? '-')) s.mor++;
      if (best.sv === (real[i].sv ?? '').replace(/ /g, '_')) s.sv++;
    });
  }
  const pct = (a, b) => `${((100 * a) / (b || 1)).toFixed(0)} %`;
  console.log(`${work} med de andra verkens glosor som underlag: ${s.total} ord`);
  console.log(`  kända former: ${s.known} (${pct(s.known, s.total)}); uppslagsordet stämmer i ${pct(s.lem, s.known)}, böjningen i ${pct(s.mor, s.known)}, den svenska glosan i ${pct(s.sv, s.known)}`);
  console.log(`  gissade från stammen: ${s.guess} (${pct(s.guess, s.total)}); uppslagsordet stämmer i ${pct(s.guessLem, s.guess)}`);
  console.log(`  okända: ${s.total - s.known - s.guess} (${pct(s.total - s.known - s.guess, s.total)})`);
  process.exit(0);
}

const work = option('--work');
if (!work || (!option('--text') && !option('--source'))) {
  console.error('Användning: node tools/suggest-gloss.mjs --work <verk> (--text <fil> | --source <källa> [--stanzas 1-10]) [--write] | --eval <verk>');
  process.exit(1);
}
let input;
if (option('--text')) input = parseStanzas(option('--text')).map(s => ({ number: s.stanza, lines: s.text.split('\n').map(x => x.trim()).filter(Boolean) }));
else {
  const [a, b] = (option('--stanzas') ?? '1-9999').split('-').map(Number);
  input = all(
    `SELECT s.number, t.text FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id
     WHERE s.work_id = ? AND t.source_id = ? AND t.lang = 'non' AND t.layer = 'norm' AND s.number BETWEEN ? AND ? ORDER BY s.number`,
    work, option('--source'), a, b ?? a,
  ).map(r => ({ number: r.number, lines: r.text.split('\n').map(x => x.trim()).filter(Boolean) }));
}

const idx = buildIndex();
let known = 0;
let total = 0;
const plan = [];
for (const st of input) {
  const stanza = db.prepare('SELECT id, (SELECT count(*) FROM line WHERE stanza_id = stanza.id) AS n FROM stanza WHERE work_id = ? AND number = ?').get(work, st.number);
  if (!stanza) {
    console.warn(`${work} ${st.number}: strofen finns inte i databasen – hoppas över`);
    continue;
  }
  if (stanza.n) continue; // har redan glosor
  const lines = st.lines.map(text => ({ text, words: suggestLine(idx, text) }));
  for (const l of lines) for (const w of l.words) (total++, w.best && known++);
  plan.push({ ...st, stanzaId: stanza.id, lines });
}

// Utskrift i glosformatets läsbara form.
for (const st of plan) {
  console.log(`§ ${st.number}`);
  for (const l of st.lines) {
    console.log(`= ${l.text}`);
    for (const lang of LANGS) console.log(`${lang} ${l.words.map(w => w.best?.[lang] ?? '?').join(' ')}`);
    console.log(`lem ${l.words.map(w => w.best?.lem ?? '?').join(' ')}`);
    console.log(`mor ${l.words.map(w => w.best?.mor ?? '?').join(' ')}`);
    for (const w of l.words) if (w.note) console.log(`# ${w.bare}: ${w.note}`);
  }
}
console.error(`${known} av ${total} ord förifyllda (${((100 * known) / Math.max(total, 1)).toFixed(0)} %) i ${plan.length} strofer`);

if (write) {
  transaction(db, () => {
    const insLine = db.prepare('INSERT INTO line (stanza_id, line_no, norm) VALUES (?, ?, ?) RETURNING id');
    const insTok = db.prepare('INSERT INTO token (line_id, pos, surface, norm, lemma_id, morph, note) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id');
    const insGloss = db.prepare('INSERT INTO token_gloss (token_id, lang, gloss) VALUES (?, ?, ?)');
    for (const st of plan) {
      db.prepare("UPDATE stanza SET gloss_source_id = 'ai', gloss_status = 'förslag' WHERE id = ?").run(st.stanzaId);
      st.lines.forEach((l, i) => {
        const lineId = insLine.get(st.stanzaId, i + 1, l.text).id;
        l.words.forEach((w, j) => {
          const lemma = w.best ? findLemma(db, w.best.lem) : null;
          const morph = w.best && !['-', '?'].includes(w.best.mor) ? w.best.mor : null;
          const tokId = insTok.get(lineId, j + 1, w.surface, w.bare, lemma?.id ?? null, morph, w.note).id;
          for (const lang of LANGS) insGloss.run(tokId, lang, (w.best?.[lang] ?? '?').replace(/_/g, ' '));
        });
      });
    }
  });
  console.error('Förslagen är skrivna (gloss_status = förslag). Kör node tools/derive.mjs och granska i appen.');
}
db.close();
