// Kvalitetskontroll av glosor, uppslagsord och morfologi i databasen.
// Hittar troliga fel: ogiltiga morfologikoder för ordklassen, uppslagsord som inte liknar
// ordformen, inkonsekvent ordklass för samma uppslagsord, glosor på fel språk, strofer där glosornas
// versrader avviker mycket från utgåvans text, omkväden som inte är lika överallt, homonymer utan
// syskon, uppslagsord som saknar rader i ordboken och ofärdiga glosförslag.
// Användning: node tools/check-content.mjs [--all] [--homonymer]
//   --all        visa alla fynd (annars högst 40 per kontroll)
//   --homonymer  lista också uppslagsord vars belägg faller i grupper utan gemensam glosa – möjliga
//                homonymer att pröva (de flesta är ett ord med flera betydelser och ska inte delas)
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { fold } from '../js/fold.js';
import { openDb } from './lib/content-db.mjs';

const showAll = process.argv.includes('--all');
const showHomonyms = process.argv.includes('--homonymer');
const db = openDb();
const report = {};
const add = (check, msg) => (report[check] ??= []).push(msg);

const tokens = db
  .prepare(
    `SELECT t.id, t.norm, t.morph, le.headword_norm AS lemma, le.pos, le.sense, s.work_id, s.number, l.line_no, l.norm AS line,
            max(CASE g.lang WHEN 'sv' THEN g.gloss END) AS sv, max(CASE g.lang WHEN 'da' THEN g.gloss END) AS da,
            max(CASE g.lang WHEN 'no' THEN g.gloss END) AS no, max(CASE g.lang WHEN 'en' THEN g.gloss END) AS en
     FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
     LEFT JOIN lemma le ON le.id = t.lemma_id LEFT JOIN token_gloss g ON g.token_id = t.id
     GROUP BY t.id ORDER BY s.work_id, s.number, l.line_no, t.pos`,
  )
  .all();
const where = t => `${t.work_id} ${t.number}:${t.line_no} ${t.norm}`;

// 1. Morfologikoder per ordklass
const G = '[mfn]', N = '(sg|pl)', C = '(nom|ack|dat|gen)';
const PATTERNS = {
  n: new RegExp(`^${G}\\.${N}\\.${C}(\\.neg)?$`), // .neg: nekande -gi, t.ex. málungi
  pn: new RegExp(`^${G}\\.${N}\\.${C}(\\.neg)?$`), // .neg: Loptki 'Lopt inte'
  a: new RegExp(`^(${G}\\.${N}\\.${C}(\\.(st|sv))?(\\.(komp|sup))?|komp|sup)$`),
  // pronomen: kön, numerus och kasus, eller person (även dualis: vit, it, okkr) och kasus; .neg som i sjálfgi
  pron: new RegExp(`^(${G}\\.${N}\\.${C}(\\.(st|sv))?(\\.neg)?|[123](sg|du|pl)\\.${C}|${C})$`),
  num: new RegExp(`^(${G}\\.${N}\\.${C}(\\.(st|sv))?)$`),
  art: new RegExp(`^${G}\\.${N}\\.${C}$`),
  // presens particip kan böjas som adjektiv (prp.m.sg.dat: sitjanda)
  v: /^(inf(\.mp)?|(pres|pret)\.(ind|konj)\.[123](sg|du|pl)(\.mp)?(\.neg)?|imp\.2(sg|pl)(\.mp)?(\.neg)?|pp\.([mfn]\.(sg|pl)\.(nom|ack|dat|gen)|n\.sg)|pp\.n\.pl\.nom|prp(\.[mfn]\.(sg|pl)\.(nom|ack|dat|gen))?)$/,
  adv: /^(komp|sup)$/,
};
const INDECL = new Set(['konj', 'prep', 'prt', 'rel', 'inf', 'interj']);
for (const t of tokens) {
  if (!t.pos) { add('saknar uppslagsord', where(t)); continue; }
  if (INDECL.has(t.pos)) {
    if (t.morph) add('morfologi på oböjligt ord', `${where(t)} (${t.lemma}.${t.pos}) ${t.morph}`);
    continue;
  }
  const re = PATTERNS[t.pos];
  if (!re) continue;
  if (!t.morph) {
    if (!['adv', 'num', 'pron'].includes(t.pos)) add('saknar morfologi', `${where(t)} (${t.lemma}.${t.pos})`);
    continue;
  }
  if (!re.test(t.morph)) add('ogiltig morfologi för ordklassen', `${where(t)} (${t.lemma}.${t.pos}) ${t.morph}`);
}

// 2. Uppslagsordet ska likna ordformen (utom suppletiva och starkt omljudda former)
const SUPPLETIVE = new Set(['vera', 'ek', 'þú', 'sá', 'hann', 'hon', 'vér', 'sik', 'góðr', 'illr', 'margr', 'lítill', 'mikill',
  'vel', 'illa', 'hinn', 'þat', 'einn', 'annarr', 'engi', 'manngi', 'sá_er', 'verri', 'betri', 'fár', 'heldr', 'fyrri', 'næst',
  'eldr', 'inn', 'tveir', 'þrír', 'vættki', 'ekki', 'hverr', 'hitki', 'gumi', 'maðr', 'sær', 'faðir', 'fótr', 'hönd', 'kýr',
  'öld', 'lifa', 'eiga', 'vita', 'munu', 'skulu', 'kunna', 'þurfa', 'mega', 'vilja', 'unna', 'ráða', 'fá', 'ganga', 'standa',
  'sjá', 'sofa', 'deyja', 'ala', 'hlæja', 'vega', 'bera', 'frændi', 'fé', 'sonr', 'nótt', 'mær', 'sjálfr', 'þinn', 'minn', 'sinn',
  'allr', 'eyrir', 'aka', 'verða']);
const skel = s => fold(s).replace(/th/g, 'd').replace(/[vw]/g, 'u').replace(/(.)\1+/g, '$1');
for (const t of tokens) {
  if (!t.lemma || SUPPLETIVE.has(t.lemma.replace(/ /g, '_')) || t.pos === 'pn') continue;
  const a = skel(t.norm).replace(/-.*$/, '');
  const b = skel(t.lemma);
  if (a.slice(0, 2) !== b.slice(0, 2) && a[0] !== b[0]) add('uppslagsord liknar inte ordformen', `${where(t)} → ${t.lemma}.${t.pos}`);
}

// 3. Samma uppslagsord med olika ordklass
for (const r of db.prepare(`SELECT headword_norm, group_concat(DISTINCT pos) AS p, count(DISTINCT pos) AS n FROM lemma GROUP BY headword_norm HAVING n > 1`).all())
  add('uppslagsord med flera ordklasser', `${r.headword_norm}: ${r.p}`);

// 3b. Uppslagsord som troligen är samma ord med två stavningar (opt/oft, mar/marr …).
// Par som verkligen är olika ord listas i DISTINCT. (Homonymer med samma stavning anges i homonyms.tsv.)
const DISTINCT = new Set(['hár|hárr', 'völlr|völr', 'fela|fella', 'kala|kalla', 'munnr|munr', 'sót|sótt', 'veggr|vegr', 'una|unna', 'vita|vitta']);
const spell = h => h.toLowerCase().replace(/pt/g, 'ft').replace(/[ǫø]/g, 'ö').replace(/œ/g, 'æ').replace(/([^aeiouyáéíóúýæöǫ])\1/g, '$1');
const spellings = new Map();
for (const l of db.prepare('SELECT headword_norm AS h, pos FROM lemma').all()) {
  const k = `${spell(l.h)}|${l.pos}`;
  spellings.set(k, new Set([...(spellings.get(k) ?? []), l.h]));
}
for (const [k, set] of spellings) {
  const hs = [...set];
  if (hs.length > 1 && !DISTINCT.has([...hs].sort().join('|'))) add('uppslagsord med två stavningar', `${hs.join(' / ')}.${k.split('|')[1]}`);
}

// 3c. Innehållsord med samma form, uppslagsord och böjning som glossas olika. Artiklar och
// bestämdhet räknas inte (de beror på sammanhanget); prepositioner o.d. får skifta och kontrolleras inte.
const ARTICLE = /^(en|ett|the|a|an|et|ei|ein|eitt)\s+|\s*\(prt\.\)/g;
const DEFINITE = /(arna|orna|erna|ene|ena|ane|erne|en|et|na|ne|n|t|a)$/; // sv/da/no bestämd form
const bare = (g, lang, pos) => {
  const b = g.toLowerCase().replace(ARTICLE, '');
  return pos === 'n' && lang !== 'en' ? b.replace(DEFINITE, '') : b;
};
const forms = new Map();
for (const t of tokens) {
  if (!['n', 'v', 'a'].includes(t.pos)) continue;
  const k = `${fold(t.norm)}|${t.lemma}${t.sense ? `~${t.sense}` : ''}.${t.pos}|${t.morph ?? ''}`;
  if (!forms.has(k)) forms.set(k, []);
  forms.get(k).push(t);
}
for (const lang of ['sv', 'da', 'no', 'en']) {
  const found = [];
  for (const [k, ts] of forms) {
    const by = new Map();
    for (const t of ts) {
      if (!t[lang]) continue;
      const b = bare(t[lang], lang, t.pos);
      by.set(b, [...(by.get(b) ?? []), t]);
    }
    if (by.size < 2) continue;
    const works = new Set(ts.map(t => t.work_id)).size;
    const [form, lemma, morph] = k.split('|');
    const refs = v => v.slice(0, 6).map(t => `${t.work_id.slice(0, 3)} ${t.number}`).join(', ') + (v.length > 6 ? ` … +${v.length - 6}` : '');
    const variants = [...by.values()].map(v => `${v[0][lang]} [${refs(v)}]`);
    found.push([works, `${ts[0].norm} (${lemma}${morph ? ' ' + morph : ''}): ${variants.join(' · ')}`]);
  }
  // mellan verken först
  for (const [, msg] of found.sort((a, b) => b[0] - a[0])) add(`samma ordform glossas olika (${lang})`, msg);
}

// 4. Glosor på fel språk (bokstäver som inte hör hemma)
const WRONG = { sv: /[æøÆØ]/, da: /[äöÄÖ]/, no: /[äöÄÖ]/, en: /[äöåæøÄÖÅÆØ]/ };
for (const t of tokens)
  for (const [lang, re] of Object.entries(WRONG))
    if (t[lang] && re.test(t[lang].replace(/Æsir/g, '')) && !/[þðáéíóúý]/.test(t[lang])) add(`glosa med fel bokstäver (${lang})`, `${where(t)} = ${t[lang]}`);

// 5. Glosornas versrader jämförda med utgåvans normaliserade text (Finnur Jónsson, alla verk)
const fj = db.prepare(
  `SELECT s.work_id, s.number, t.text FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id
   WHERE t.lang = 'non' AND t.layer = 'norm' AND t.source_id LIKE 'fj1932%'`,
).all();
const lines = db.prepare(`SELECT s.work_id, s.number, group_concat(l.norm, ' ') AS text FROM line l JOIN stanza s ON s.id = l.stanza_id GROUP BY s.id`).all();
const lineBy = new Map(lines.map(r => [`${r.work_id}:${r.number}`, r.text]));
for (const r of fj) {
  const words = text => fold(text).split(' ').map(skel).filter(w => w.length > 2);
  const mine = words(lineBy.get(`${r.work_id}:${r.number}`) ?? '');
  const theirs = words(r.text);
  if (!theirs.length || !mine.length) continue;
  const like = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))));
  const share = (xs, ys) => xs.filter(x => ys.some(y => like(x, y))).length / xs.length;
  // Ett förkortat omkväde (t.ex. Völuspá 49 hos Bugge) ryms helt i utgåvans text och räknas inte som avvikelse.
  const ratio = Math.max(share(theirs, mine), share(mine, theirs));
  if (ratio < 0.6) add('versrader avviker från utgåvan', `${r.work_id} ${r.number}: ${(ratio * 100).toFixed(0)} % ordöverensstämmelse`);
}

// 7. Omkväden: rader med samma (refrain_id, refrain_line) ska ha samma text, uppslagsord, böjning och glosor.
{
  const sig = db.prepare(
    `SELECT l.norm || ' ¦ ' || group_concat(coalesce(t.lemma_id, '?') || '/' || coalesce(t.morph, '-') || '/' ||
            (SELECT group_concat(lang || '=' || gloss, ',') FROM (SELECT lang, gloss FROM token_gloss g WHERE g.token_id = t.id AND lang IN ('sv','da','no','en') ORDER BY lang)), ' ') AS s
     FROM line l JOIN token t ON t.line_id = l.id WHERE l.id = ? GROUP BY l.id`,
  );
  const groups = db.prepare(
    `SELECT l.refrain_id, l.refrain_line, group_concat(l.id) AS ids, group_concat(s.work_id || ' ' || s.number, ', ') AS where_
     FROM line l JOIN stanza s ON s.id = l.stanza_id WHERE l.refrain_id IS NOT NULL GROUP BY l.refrain_id, l.refrain_line`,
  ).all();
  for (const g of groups) {
    const sigs = new Set(g.ids.split(',').map(id => sig.get(Number(id))?.s));
    if (sigs.size > 1) add('omkväde som inte är lika överallt', `${g.refrain_id} rad ${g.refrain_line}: ${g.where_}`);
  }
}

// 8. Homonymer: ett huvudord med homonymer behöver minst två (triggrarna i schemat sköter resten).
for (const r of db.prepare('SELECT headword_norm, pos, count(*) AS n FROM lemma WHERE sense IS NOT NULL GROUP BY headword_norm, pos HAVING n < 2').all())
  add('homonym utan syskon', `${r.headword_norm}.${r.pos}`);

// 9. Ordboken: varje uppslagsord ska ha en rad per släktordsspråk och en färöisk glosa (tom = ännu inte gjord).
{
  const langs = db.prepare('SELECT DISTINCT lang FROM lemma_cognate').all().map(r => r.lang);
  for (const lang of langs)
    for (const r of db.prepare(`SELECT headword_norm, sense, pos FROM lemma le WHERE NOT EXISTS (SELECT 1 FROM lemma_cognate c WHERE c.lemma_id = le.id AND c.lang = ?)`).all(lang))
      add(`saknar släktordsrad (${lang})`, `${r.headword_norm}${r.sense ? '~' + r.sense : ''}.${r.pos}`);
  for (const r of db.prepare(`SELECT headword_norm, sense, pos FROM lemma le WHERE NOT EXISTS (SELECT 1 FROM lemma_gloss g WHERE g.lemma_id = le.id AND g.lang = 'fo' AND g.gloss IS NOT NULL)`).all())
    add('saknar färöisk glosa', `${r.headword_norm}${r.sense ? '~' + r.sense : ''}.${r.pos}`);
}

// 10. Glosförslag som ännu inte är granskade (suggest-gloss.mjs): okända ord och strofer med status förslag.
for (const r of db.prepare(
  `SELECT s.work_id, s.number, sum(t.lemma_id IS NULL) AS unknown, count(t.id) AS n FROM stanza s
   JOIN line l ON l.stanza_id = s.id JOIN token t ON t.line_id = l.id WHERE s.gloss_status = 'förslag' GROUP BY s.id ORDER BY s.work_id, s.number`).all())
  add('glosförslag att granska', `${r.work_id} ${r.number}: ${r.n} ord, varav ${r.unknown} utan uppslagsord`);

// 11. Gränssnittstexter: nycklar som finns på svenska men saknas på ett annat gränssnittsspråk (visas då på svenska),
// och nycklar som bara finns på andra språk. Frivilliga nycklar (langIn.*: språknamnet i "på danska",
// där språket behöver en egen form) räknas inte.
for (const { code } of db.prepare("SELECT code FROM ui_language WHERE code <> 'sv' ORDER BY sort").all()) {
  for (const r of db.prepare("SELECT key FROM ui_text WHERE lang = 'sv' AND key NOT IN (SELECT key FROM ui_text WHERE lang = ?) ORDER BY key").all(code))
    add(`gränssnittstext saknas (${code})`, r.key);
  for (const r of db.prepare("SELECT key FROM ui_text WHERE lang = ? AND key NOT LIKE 'langIn.%' AND key NOT IN (SELECT key FROM ui_text WHERE lang = 'sv') ORDER BY key").all(code))
    add('gränssnittstext saknas på svenska', `${r.key} (${code})`);
}

// 6. Möjliga homonymer: belägg av samma uppslagsord som inte delar någon glosa (första fyra bokstäverna)
// på något av språken. Uppslagsord som redan är uppdelade i homonyms.tsv hoppas över.
if (showHomonyms) {
  const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'en', 'ett', 'et', 'ei', 'av', 'af', 'til', 'till', 'for', 'för', 'med', 'with', 'in', 'i', 'på', 'on', 'om']);
  const stems = t => new Set(['sv', 'da', 'no', 'en'].flatMap(l => (t[l] ?? '').toLowerCase().split(/[\s_-]+/).filter(w => w && !STOP.has(w)).map(w => `${l}:${w.replace(/[()]/g, '').slice(0, 4)}`)));
  const byLemma = new Map();
  for (const t of tokens) if (['n', 'v', 'a', 'pn'].includes(t.pos) && !t.sense) byLemma.set(`${t.lemma}.${t.pos}`, [...(byLemma.get(`${t.lemma}.${t.pos}`) ?? []), t]);
  for (const [key, ts] of byLemma) {
    const groups = [];
    for (const t of ts) {
      const g = { s: stems(t), ts: [t] };
      for (const o of groups.filter(o => [...g.s].some(x => o.s.has(x)))) {
        o.s.forEach(x => g.s.add(x));
        g.ts.push(...o.ts);
        groups.splice(groups.indexOf(o), 1);
      }
      groups.push(g);
    }
    if (groups.length > 1) add('möjliga homonymer', `${key}: ${groups.map(g => `${g.ts[0].sv} [${g.ts.slice(0, 4).map(t => `${t.work_id.slice(0, 3)} ${t.number}`).join(', ')}]`).join(' · ')}`);
  }
}

// Utskrift
let total = 0;
for (const [check, items] of Object.entries(report)) {
  total += items.length;
  console.log(`\n## ${check} (${items.length})`);
  for (const m of showAll ? items : items.slice(0, 40)) console.log(`  ${m}`);
  if (!showAll && items.length > 40) console.log(`  … och ${items.length - 40} till (--all visar alla)`);
}
console.log(`\nTotalt ${total} fynd.`);
process.exit(0);
