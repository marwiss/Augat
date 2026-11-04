// Räknar fram de härledda tabellerna i databasen ur källtabellerna (se tools/schema.sql):
// ord-för-ord-lagren (sv, da, no, en ur glosorna; färöiska ur lemma_gloss, böjt efter sammanhanget), böjningen
// för alla böjliga uppslagsord,
// etymologiska lager ur släktorden, historiska och rekonstruerade språkformer, grundbetydelser,
// ordbokens former, Zoëga-artiklar, blad och lägen på bladen, uttal, ljudfiler och sökindex.
// Bygger sedan den fristående varianten (standalone/). Källdata ändras inte.
// Användning: node tools/derive.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { openDb, transaction, lemmaKeyOf, query, DB_PATH } from './lib/content-db.mjs';
import { fold } from '../js/fold.js';
import { toIpa } from '../js/ipa.js';
import { reconstructLines, oldEnglishLines } from './lib/reconstruct.mjs';
import { loadKaikki, kaikkiInfo, loadSoederwall, loadRundata, historicalLines } from './lib/historical.mjs';
import { inflectSwedish } from './lib/sv-inflect.mjs';
import { inflectDanish } from './lib/da-inflect.mjs';
import { inflectNorwegian } from './lib/no-inflect.mjs';
import { inflectEnglish } from './lib/en-inflect.mjs';
import { inflectFaroese } from './lib/fo-inflect.mjs';
import { matchToken } from '../js/match.js';
import { inflectLemma } from './lib/non-inflect.mjs';

const GLOSS_LANGS = ['sv', 'da', 'no', 'en'];
const INFLECT = { sv: inflectSwedish, da: inflectDanish, no: inflectNorwegian, en: inflectEnglish, fo: inflectFaroese };
const HIST_LANGS = ['sv-old', 'da-old', 'svr-old', 'gut-old', 'urn-old'];

const db = openDb({ write: true, label: 'fore-derive' });
const { all } = query(db);
function insert(table, rows, columns = rows.length ? Object.keys(rows[0]) : []) {
  if (!rows.length) return;
  const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
  for (const r of rows) stmt.run(...columns.map(c => r[c] ?? null));
}

// Historiska källor (saknas de används bara regler).
const kaikki = loadKaikki(join(ROOT, 'sources', 'kaikki', 'old-norse.jsonl'));
const histCtx = {
  info: (lemma, pos) => kaikkiInfo(kaikki, lemma, pos),
  soederwall: loadSoederwall(join(ROOT, 'sources', 'soederwall', 'soederwall.xml')),
  rundata: loadRundata(join(ROOT, 'sources', 'rundata', 'srd')),
};
console.log(`  historiska källor: Wiktionary ${kaikki.size} uppslagsord, Söderwall ${histCtx.soederwall.size}, Rundata ${histCtx.rundata.size} ordpar`);

transaction(db, () => {
  // Rensa allt härlett.
  db.exec(`
    DELETE FROM stanza_text WHERE derived = 1;
    DELETE FROM token_gloss WHERE lang NOT IN ('sv', 'da', 'no', 'en');
    DELETE FROM lemma_historic; DELETE FROM lemma_translation; DELETE FROM lemma_form;
    DELETE FROM stanza_region; DELETE FROM stanza_ipa; DELETE FROM audio; DELETE FROM word_audio; DELETE FROM search_fts;
    UPDATE lemma SET zoega_text = NULL;
    UPDATE stanza SET folio_id = NULL, folio_end_id = NULL;
    DELETE FROM stanza_theme WHERE derived = 1;`);

  // Teman ur uppslagsorden (theme_lemma): varje strof där något av temats ord förekommer.
  db.exec(`INSERT OR IGNORE INTO stanza_theme (stanza_id, theme_id, derived)
           SELECT DISTINCT l.stanza_id, tl.theme_id, 1 FROM theme_lemma tl
           JOIN token t ON t.lemma_id = tl.lemma_id JOIN line l ON l.id = t.line_id`);

  // Uppslagsord och ordlistor per uppslagsord.
  const lemmas = new Map(all('SELECT id, headword_norm, pos, sense FROM lemma').map(r => [r.id, { ...r, key: lemmaKeyOf(r) }]));
  const lemmaGloss = lang => new Map(all('SELECT lemma_id, gloss FROM lemma_gloss WHERE lang = ? AND gloss IS NOT NULL', lang).map(r => [r.lemma_id, r.gloss]));
  const FO = lemmaGloss('fo');
  const OE = new Map([...lemmaGloss('en-old')].map(([id, g]) => [String(id), g]));
  const cognateLangs = all('SELECT DISTINCT lang FROM lemma_cognate').map(r => r.lang);
  const COGNATES = Object.fromEntries(cognateLangs.map(lang => [lang, new Map(all('SELECT lemma_id, word, hist_word FROM lemma_cognate WHERE lang = ?', lang).map(r => [r.lemma_id, r]))]));
  // Sammansatta ords delar (för etymologiskt ord för ord när ordet saknar eget släktord).
  const PARTS = new Map();
  for (const p of all('SELECT lemma_id, part_lemma_id FROM lemma_part ORDER BY lemma_id, part_no')) PARTS.set(p.lemma_id, [...(PARTS.get(p.lemma_id) ?? []), p.part_lemma_id]);
  // Etymologiskt ord för ord: släktordet böjt efter sammanhanget; för ett sammansatt ord utan eget
  // släktord delarnas släktord (broder-bane); annars ett äldre släktord med † (†wīgan); annars null.
  const etymWord = (lang, lem, t) => {
    const c = COGNATES[lang].get(lem.id);
    if (c?.word) return (INFLECT[lang] ?? (w => w))(c.word, lem.pos, t.morph, lem.headword_norm, t.norm);
    const parts = PARTS.get(lem.id)?.map(id => COGNATES[lang].get(id)).map(pc => pc?.word ?? (pc?.hist_word ? `†${pc.hist_word}` : null));
    if (parts?.length && parts.every(Boolean)) return parts.join('-');
    return c?.hist_word ? `†${c.hist_word}` : null;
  };

  const insertGloss = db.prepare('INSERT INTO token_gloss (token_id, lang, gloss) VALUES (?, ?, ?)');
  const texts = [];
  const foMissing = new Set();
  const histForms = new Map(); // `${lemma_id}|${lang}` -> { form, source }
  const histStats = Object.fromEntries(HIST_LANGS.map(l => [l, { attested: 0, total: 0 }]));

  const stanzas = all('SELECT id, work_id, number, gloss_source_id, gloss_status FROM stanza ORDER BY work_id, number');
  const linesOf = db.prepare('SELECT id, line_no, norm FROM line WHERE stanza_id = ? ORDER BY line_no');
  const tokensOf = db.prepare(
    `SELECT t.id, t.norm, t.morph, t.lemma_id,
            max(CASE g.lang WHEN 'sv' THEN g.gloss END) AS sv, max(CASE g.lang WHEN 'da' THEN g.gloss END) AS da,
            max(CASE g.lang WHEN 'no' THEN g.gloss END) AS no, max(CASE g.lang WHEN 'en' THEN g.gloss END) AS en
     FROM token t LEFT JOIN token_gloss g ON g.token_id = t.id WHERE t.line_id = ? GROUP BY t.id ORDER BY t.pos`,
  );
  const hasNorm = new Set(all("SELECT stanza_id FROM stanza_text WHERE lang = 'non' AND layer = 'norm' AND derived = 0").map(r => r.stanza_id));

  for (const st of stanzas) {
    const lines = linesOf.all(st.id).map(l => ({ ...l, tokens: tokensOf.all(l.id) }));
    if (!lines.length) continue;
    const src = st.gloss_source_id ?? 'ai';
    const status = st.gloss_status ?? 'ai-utkast';
    const wfw = Object.fromEntries(GLOSS_LANGS.map(l => [l, []]));
    const foLines = [];
    const etyLines = Object.fromEntries(cognateLangs.map(l => [l, []]));
    lines.forEach((l, i) => {
      for (const t of l.tokens) {
        const lem = lemmas.get(t.lemma_id);
        // Färöiska: ordlistans glosa i grundform, böjd efter sammanhanget (annars engelsk glosa inom hakparentes).
        const fo = lem && FO.get(lem.id);
        if (lem && !fo) foMissing.add(lem.key);
        const foGloss = fo ? inflectFaroese(fo, lem.pos, t.morph, lem.headword_norm, t.norm) : `[${t.en ?? '?'}]`;
        insertGloss.run(t.id, 'fo', foGloss);
        (foLines[i] ??= []).push(foGloss);
        // Etymologiskt ord för ord (se etymWord), annars den vanliga glosan inom parentes.
        for (const lang of cognateLangs) {
          const plain = lang === 'fo' ? foGloss : t[lang] ?? t.en ?? '?';
          const ety = (lem && etymWord(lang, lem, t)) ?? `(${plain})`;
          insertGloss.run(t.id, `${lang}-ety`, ety);
          (etyLines[lang][i] ??= []).push(ety);
        }
      }
      for (const lang of GLOSS_LANGS) wfw[lang].push(l.tokens.map(t => t[lang] ?? '?').join(' '));
    });
    const add = (lang, layer, source_id, st_status, text) => texts.push({ stanza_id: st.id, lang, layer, source_id, status: st_status, text, derived: 1 });
    for (const [lang, ls] of Object.entries(wfw)) add(lang, 'wfw', src, status, ls.join('\n'));
    // Härledda lager av glosförslag är själva förslag.
    const aiStatus = status === 'förslag' ? 'förslag' : 'ai-utkast';
    add('fo', 'wfw', 'ai', aiStatus, foLines.map(l => l.join(' ')).join('\n'));
    for (const [lang, ls] of Object.entries(etyLines)) add(lang, 'etym', 'ai', aiStatus, ls.map(l => l.join(' ')).join('\n'));
    // Rekonstruerade språkformer (regelbaserade, se tools/lib/reconstruct.mjs och historical.mjs).
    const normLines = lines.map(l => l.norm);
    add('no-old', 'old', 'rekonstruktion', 'rekonstruktion', reconstructLines(normLines, 'no-old'));
    const histTokens = lines.map(l => l.tokens.map(t => {
      const lem = lemmas.get(t.lemma_id);
      return { norm: t.norm, morph: t.morph, lemma: lem?.headword_norm ?? null, pos: lem?.pos ?? null, key: lem ? String(lem.id) : null };
    }));
    for (const lang of HIST_LANGS) {
      const r = historicalLines(histTokens, lang, histCtx);
      add(lang, 'old', 'rekonstruktion', 'rekonstruktion', r.text);
      histStats[lang].attested += r.attested;
      histStats[lang].total += r.total;
      for (const [key, f] of r.forms) if (!histForms.has(`${key}|${lang}`) || f.source !== 'regel') histForms.set(`${key}|${lang}`, f);
    }
    add('en-old', 'old', 'rekonstruktion', 'rekonstruktion',
      oldEnglishLines(lines.map(l => ({ tokens: l.tokens.map(t => ({ lemmaKey: t.lemma_id ? String(t.lemma_id) : null, gloss: t.en })) })), OE));
    // Saknar strofen normaliserad text från någon utgåva fylls den i från glosornas versrader.
    if (!hasNorm.has(st.id)) add('non', 'norm', src, status, normLines.join('\n'));
  }
  insert('stanza_text', texts, ['stanza_id', 'lang', 'layer', 'source_id', 'status', 'text', 'derived']);
  if (foMissing.size) console.log(`  färöiska glosor saknas för ${foMissing.size} uppslagsord (visas med engelsk glosa): ${[...foMissing].slice(0, 12).join(', ')} …`);

  // Historiska former per uppslagsord, och andel belagda ord per språkform.
  insert('lemma_historic', [...histForms].filter(([, f]) => f.form).map(([k, f]) => {
    const [id, lang] = k.split('|');
    return { lemma_id: Number(id), lang, form: f.form, source: f.source };
  }));
  for (const [lang, s] of Object.entries(histStats)) console.log(`  ${lang}: ${Math.round((100 * s.attested) / (s.total || 1))} % av orden belagda i källorna`);

  // Grundbetydelser: de vanligaste glosorna per språk; för uppslagsord utan belägg i texten lemma_gloss.
  {
    const rows = all(
      // Glosor till grundformer (nominativ singular, infinitiv, maskulinum nominativ) går före böjda former.
      `SELECT t.lemma_id, g.lang, g.gloss, count(*) AS n,
              max(t.morph IS NULL OR t.morph = 'inf' OR t.morph LIKE '_.sg.nom' OR t.morph LIKE 'm.sg.nom.%') AS base
       FROM token t JOIN token_gloss g ON g.token_id = t.id
       WHERE t.lemma_id IS NOT NULL GROUP BY t.lemma_id, g.lang, lower(g.gloss) ORDER BY t.lemma_id, g.lang, base DESC, n DESC`,
    );
    const best = new Map();
    for (const r of rows) {
      const gloss = r.gloss.replace(/\((prt|ptc|art|smáo)\.\)/g, '').trim();
      if (!gloss || gloss.startsWith('[') || r.lang.endsWith('-ety')) continue;
      const key = `${r.lemma_id}:${r.lang}`;
      const cur = best.get(key);
      if (!cur) best.set(key, { lemma_id: r.lemma_id, lang: r.lang, glosses: [gloss] });
      else if (cur.glosses.length < 4 && !cur.glosses.includes(gloss)) cur.glosses.push(gloss);
    }
    for (const r of all("SELECT lemma_id, lang, gloss FROM lemma_gloss WHERE gloss IS NOT NULL AND lang <> 'en-old'")) {
      const gloss = r.gloss.replace(/\((prt|ptc|art|smáo)\.\)/g, '').trim();
      if (gloss && !best.has(`${r.lemma_id}:${r.lang}`)) best.set(`${r.lemma_id}:${r.lang}`, { lemma_id: r.lemma_id, lang: r.lang, glosses: [gloss] });
    }
    insert('lemma_translation', [...best.values()].map(b => ({ lemma_id: b.lemma_id, lang: b.lang, translation: b.glosses.join(', ') })));
  }

  // Ordbokens former: huvudordet, stavningsvarianter, textens böjningsformer och ord i manuskripttexten,
  // utgåvans normaliserade text och modern isländska som kan kopplas till glosornas ord.
  {
    const insertForm = db.prepare('INSERT INTO lemma_form (lemma_id, form, form_folded) VALUES (?, ?, ?)');
    const seen = new Set();
    const addForm = (id, form) => {
      const f = fold(form);
      if (!f || seen.has(`${id}:${f}`)) return false;
      insertForm.run(id, form, f);
      seen.add(`${id}:${f}`);
      return true;
    };
    for (const l of lemmas.values()) addForm(l.id, l.headword_norm);
    for (const t of all('SELECT t.lemma_id, t.norm FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id WHERE t.lemma_id IS NOT NULL ORDER BY s.work_id, s.number, l.line_no, t.pos'))
      addForm(t.lemma_id, t.norm);
    for (const v of all('SELECT lemma_id, variant FROM lemma_variant')) addForm(v.lemma_id, v.variant);
    // Former som redan hör till ett annat uppslagsord kopplas inte om.
    const owners = new Map();
    for (const k of seen) {
      const [id, f] = [Number(k.slice(0, k.indexOf(':'))), k.slice(k.indexOf(':') + 1)];
      if (!owners.has(f)) owners.set(f, new Set());
      owners.get(f).add(id);
    }
    const tokStmt = db.prepare('SELECT t.norm, t.lemma_id FROM token t JOIN line l ON l.id = t.line_id WHERE l.stanza_id = ? ORDER BY l.line_no, t.pos');
    let added = 0;
    for (const t of all(`SELECT s.id AS stanza_id, t.text FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id
                         WHERE ((t.lang = 'non' AND t.layer IN ('dipl', 'norm')) OR (t.lang = 'is' AND t.layer = 'modern'))
                         ORDER BY CASE t.layer WHEN 'norm' THEN 0 WHEN 'modern' THEN 1 ELSE 2 END, s.work_id, s.number, t.source_id`)) {
      const toks = tokStmt.all(t.stanza_id).map(r => ({ ...r, gloss: {} }));
      if (!toks.length) continue;
      const words = t.text.replace(/\{|\}/g, '').split(/\s+/).map(w => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')).filter(w => /\p{L}/u.test(w));
      words.forEach((w, i) => {
        const m = matchToken(toks, w, 'non', words.length > 1 ? i / (words.length - 1) : 0);
        if (!m?.lemma_id) return;
        const f = fold(w);
        if (owners.has(f) && !owners.get(f).has(m.lemma_id)) return;
        if (addForm(m.lemma_id, w.toLowerCase())) added++;
      });
    }
    console.log(`  stavningsvarianter i ordboken: +${added}`);
  }

  // Zoëgas ordbok (1910), om källfilen finns (fetch-sources.mjs).
  {
    const file = join(ROOT, 'sources', 'zoega', 'no-markup.json');
    if (existsSync(file)) {
      const entries = new Map();
      for (const e of JSON.parse(readFileSync(file, 'utf8'))) {
        const k = e.word.toLowerCase();
        entries.set(k, [...(entries.get(k) ?? []), e.definitions.join(' ')]);
      }
      const variants = w => [w, w.replace(/ö/g, 'ǫ'), w.replace(/ǫ/g, 'ö'), w.replace(/æ/g, 'œ'), w.replace(/ö/g, 'ø')];
      const upd = db.prepare('UPDATE lemma SET zoega_text = ? WHERE id = ?');
      // Huvudordet först, sedan registrerade stavningsvarianter (t.ex. Zoëgas stavning).
      const spellings = new Map();
      for (const v of all('SELECT lemma_id, variant FROM lemma_variant')) spellings.set(v.lemma_id, [...(spellings.get(v.lemma_id) ?? []), v.variant]);
      let hit = 0;
      for (const le of lemmas.values()) {
        const key = [le.headword_norm, ...(spellings.get(le.id) ?? [])].flatMap(w => variants(w.toLowerCase())).find(v => entries.has(v));
        if (key) upd.run(entries.get(key).join(' ‖ '), le.id), hit++;
      }
      console.log(`  Zoëga-artiklar: ${hit} uppslagsord`);
    }
  }

  // Böjning för alla böjliga uppslagsord (tools/lib/non-inflect.mjs): handskrivna mönster (paradigm),
  // annars Zoëgas uppgifter och regelbundna mönster; formerna i texterna går alltid före.
  {
    db.exec('DELETE FROM inflection_form; DELETE FROM inflection;');
    const base = new Map(all('SELECT lemma_id, kind, gender, pp FROM paradigm').map(p => [p.lemma_id, { ...p, forms: {} }]));
    for (const f of all('SELECT lemma_id, row, col, form FROM paradigm_form')) base.get(f.lemma_id).forms[`${f.row}|${f.col}`] = f.form;
    const attested = new Map();
    for (const t of all('SELECT lemma_id, morph, norm AS form FROM token WHERE lemma_id IS NOT NULL AND morph IS NOT NULL ORDER BY id'))
      attested.set(t.lemma_id, [...(attested.get(t.lemma_id) ?? []), t]);
    const insInfl = db.prepare('INSERT INTO inflection (lemma_id, kind, gender, weak, strong, pp, basis) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const insForm = db.prepare('INSERT INTO inflection_form (lemma_id, row, col, form, attested) VALUES (?, ?, ?, ?, ?)');
    const byBasis = {};
    for (const le of all("SELECT id, headword_norm, pos, zoega_text FROM lemma WHERE pos IN ('n', 'pn', 'a', 'v', 'pron', 'num', 'art')")) {
      const r = inflectLemma({ headword: le.headword_norm, pos: le.pos, zoega: le.zoega_text, attested: attested.get(le.id), base: base.get(le.id) });
      if (!r || !Object.keys(r.forms).length) continue;
      insInfl.run(le.id, r.kind, r.gender ?? null, r.weak ? 1 : 0, r.strong ? 1 : 0, r.pp ?? null, r.basis);
      for (const [k, form] of Object.entries(r.forms)) {
        const [row, col] = k.split('|');
        insForm.run(le.id, row, Number(col), form, r.attested.has(k) ? 1 : 0);
      }
      byBasis[r.basis] = (byBasis[r.basis] ?? 0) + 1;
    }
    console.log(`  böjning: ${Object.values(byBasis).reduce((a, b) => a + b, 0)} uppslagsord (${Object.entries(byBasis).map(([k, v]) => `${k} ${v}`).join(', ')})`);
  }

  // Blad: strofens första och sista blad ur folio_range. Strofer utan diplomatarisk text i ett verk
  // som har sådan (t.ex. Völuspá 34, 54 och 65, som bara finns i Hauksbók) kopplas inte till något blad,
  // om de inte har en sida i en annan handskrift (stanza_page).
  const withDipl = new Set(all("SELECT stanza_id FROM stanza_text WHERE lang = 'non' AND layer = 'dipl'").map(r => r.stanza_id));
  const worksWithDipl = new Set(all("SELECT DISTINCT s.work_id FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id WHERE t.lang = 'non' AND t.layer = 'dipl'").map(r => r.work_id));
  const ranges = all(`SELECT r.*, f.sort AS fsort, f.manuscript_id, f.name FROM folio_range r JOIN folio f ON f.id = r.folio_id ORDER BY f.manuscript_id, f.sort, r.sort`);
  {
    const upd = db.prepare('UPDATE stanza SET folio_id = ?, folio_end_id = ? WHERE id = ?');
    for (const s of stanzas) {
      if (worksWithDipl.has(s.work_id) && !withDipl.has(s.id)) continue;
      const f = ranges.filter(r => r.work_id === s.work_id && r.first <= s.number && s.number <= r.last).map(r => r.folio_id);
      if (f.length) upd.run(f[0], f.length > 1 ? f[f.length - 1] : null, s.id);
    }
    const onPage = all('SELECT p.work_id, p.number, p.folio_id FROM stanza_page p JOIN folio f ON f.id = p.folio_id ORDER BY f.sort');
    for (const s of stanzas) {
      const f = onPage.filter(p => p.work_id === s.work_id && p.number === s.number).map(p => p.folio_id);
      if (f.length) upd.run(f[0], f.length > 1 ? f[f.length - 1] : null, s.id);
    }
  }

  // Ungefärlig position för varje strof på bladet: stroferna fördelas över textytan efter mängden
  // diplomatarisk text (annars den normaliserade texten); en strof som fortsätter på ett annat blad räknas till hälften.
  {
    const diplLen = new Map(all("SELECT stanza_id, text FROM stanza_text WHERE lang = 'non' AND layer = 'dipl'").map(r => [r.stanza_id, r.text.replace(/\{|\}/g, '').length]));
    const normLen = new Map(all('SELECT stanza_id, sum(length(norm)) AS n FROM line GROUP BY stanza_id').map(r => [r.stanza_id, r.n]));
    const stanzaId = new Map(stanzas.map(s => [`${s.work_id}:${s.number}`, s.id]));
    const rows = [];
    for (const ms of all('SELECT * FROM manuscript')) {
      const msRanges = ranges.filter(r => r.manuscript_id === ms.id);
      for (const f of all('SELECT * FROM folio WHERE manuscript_id = ? ORDER BY sort', ms.id)) {
        const box = { x: f.text_x ?? 0.1, y: f.text_y ?? 0.1, w: f.text_w ?? 0.8, h: f.text_h ?? 0.8 };
        const items = [];
        for (const r of msRanges.filter(r => r.folio_id === f.id)) {
          for (let n = r.first; n <= r.last; n++) {
            const sid = stanzaId.get(`${r.work_id}:${n}`);
            if (!sid || (worksWithDipl.has(r.work_id) && !withDipl.has(sid))) continue; // t.ex. Völuspá 34 (bara Hauksbók)
            const straddle = (n === r.first && msRanges.some(o => o.folio_id !== f.id && o.work_id === r.work_id && o.last === n)) ||
                             (n === r.last && msRanges.some(o => o.folio_id !== f.id && o.work_id === r.work_id && o.first === n));
            const len = diplLen.get(sid) ?? normLen.get(sid) ?? 0;
            if (len) items.push({ sid, len: len * (straddle ? 0.5 : 1) });
          }
        }
        const start = f.other_before;
        const end = 1 - f.other_after;
        const total = items.reduce((a, b) => a + b.len, 0) || 1;
        let acc = 0;
        for (const it of items) {
          const y0 = start + ((end - start) * acc) / total;
          acc += it.len;
          const y1 = start + ((end - start) * acc) / total;
          rows.push({ stanza_id: it.sid, folio_id: f.id, x: box.x, y: box.y + box.h * y0, w: box.w, h: box.h * (y1 - y0) });
        }
      }
    }
    for (const p of all('SELECT p.*, f.text_x, f.text_w FROM stanza_page p JOIN folio f ON f.id = p.folio_id')) {
      const sid = stanzaId.get(`${p.work_id}:${p.number}`);
      if (sid) rows.push({ stanza_id: sid, folio_id: p.folio_id, x: p.text_x, y: p.y0, w: p.text_w, h: p.y1 - p.y0 });
    }
    insert('stanza_region', rows);
  }

  // Rekonstruerat uttal (IPA) per strof, från glosornas versrader eller normaliserad text.
  insert('stanza_ipa', all(
    `SELECT s.id,
            (SELECT group_concat(norm, char(10)) FROM (SELECT norm FROM line WHERE stanza_id = s.id ORDER BY line_no)) AS lines,
            (SELECT text FROM stanza_text WHERE stanza_id = s.id AND lang = 'non' AND layer = 'norm' LIMIT 1) AS norm
     FROM stanza s`,
  ).filter(r => r.lines || r.norm).map(r => ({ stanza_id: r.id, lang: 'non', ipa: toIpa(r.lines ?? r.norm) })));

  // Inspelningar: audio/<verk>/<NNN>.<språk>.<lager>.(mp3|ogg|wav). Talsyntesen görs i webbläsaren
  // (js/espeak.js); äldre genererade filer (<…>.tts.mp3) registreras inte.
  {
    const readers = new Map(all('SELECT path, reader FROM recording').map(r => [r.path, r.reader]));
    const stanzaId = new Map(stanzas.map(s => [`${s.work_id}:${s.number}`, s.id]));
    for (const { id: work } of all('SELECT id FROM work WHERE stanza_count IS NOT NULL')) {
      const dir = join(ROOT, 'audio', work);
      if (!existsSync(dir)) continue;
      const byKey = new Map();
      for (const f of readdirSync(dir)) {
        const m = f.match(/^(\d+)\.([a-z-]+)\.([a-z]+)\.(mp3|ogg|wav)$/);
        const sid = m && stanzaId.get(`${work}:${+m[1]}`);
        if (!sid) continue;
        const path = `audio/${work}/${f}`;
        byKey.set(`${sid}|${m[2]}|${m[3]}`, { stanza_id: sid, lang: m[2], layer: m[3], path, kind: 'inspelning', reader: readers.get(path) || null });
      }
      insert('audio', [...byKey.values()]);
    }
    const dir = join(ROOT, 'audio', 'ord');
    const files = existsSync(dir) ? readdirSync(dir).filter(f => /\.(mp3|ogg|wav)$/.test(f) && !f.includes('.tts.')) : [];
    insert('word_audio', files.map(f => ({ key: f.replace(/\.(mp3|ogg|wav)$/, ''), path: `audio/ord/${f}` })));
    if (files.length) console.log(`  ordljud: ${files.length} filer`);
  }

  // Fulltextindex över alla textlager.
  const fts = db.prepare('INSERT INTO search_fts (stanza_id, lang, layer, source_id, text_folded) VALUES (?, ?, ?, ?, ?)');
  for (const t of all('SELECT stanza_id, lang, layer, source_id, text FROM stanza_text')) fts.run(t.stanza_id, t.lang, t.layer, t.source_id, fold(t.text));

  db.prepare("INSERT INTO meta (key, value) VALUES ('derived_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(new Date().toISOString());
  const fk = all('PRAGMA foreign_key_check');
  if (fk.length) throw new Error(`främmande nycklar: ${JSON.stringify(fk.slice(0, 5))}`);
});

db.exec("INSERT INTO search_fts(search_fts) VALUES('optimize')");
db.exec('VACUUM');
const count = t => db.prepare(`SELECT count(*) AS n FROM ${t}`).get().n;
console.log(`Härledde ${DB_PATH}\n` + ['stanza_text', 'token_gloss', 'lemma_form', 'lemma_translation', 'lemma_historic', 'search_fts'].map(t => `  ${t}: ${count(t)}`).join('\n'));
db.close();

// Fristående variant för file:// (standalone/), så att index.html fungerar utan webbserver.
await import('./build-standalone.mjs');
