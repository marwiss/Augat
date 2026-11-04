// Tunn wrapper kring sql.js. Vyerna anropar bara funktionerna här, aldrig SQL direkt.
import { fold, wordAudioKey } from './fold.js';
import { APP } from './app-info.js';
import { langChain, pickLang } from './i18n.js';

let db = null;

// Fristående variant (index.html öppnad från disken): databasen och WASM ligger inbäddade
// som base64 i standalone/data.js, eftersom webbläsaren inte tillåter fetch från file://.
const fromBase64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

export async function openDatabase(onProgress) {
  /* global initSqlJs */
  const embedded = globalThis.__EDDA_DATA;
  if (embedded) {
    const SQL = await initSqlJs({ wasmBinary: fromBase64(embedded.wasm) });
    db = new SQL.Database(fromBase64(embedded.db));
    onProgress?.(1);
    return;
  }
  const SQL = await initSqlJs({ locateFile: f => `vendor/sql.js/${f}` });
  const res = await fetch(APP.dbFile);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get('Content-Length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (total && onProgress) onProgress(loaded / total);
  }
  const bytes = new Uint8Array(loaded);
  let off = 0;
  for (const c of chunks) bytes.set(c, (off += c.length) - c.length);
  db = new SQL.Database(bytes);
}

function all(sql, params = {}) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
const one = (sql, params) => all(sql, params)[0] ?? null;

// Parametrar för "IN (…)" med en lista av id:n: idList(ids) → '$i0,$i1', idParams(ids) → { $i0: …, $i1: … }.
const idList = ids => ids.map((_, i) => `$i${i}`).join(',');
const idParams = ids => Object.fromEntries(ids.map((id, i) => [`$i${i}`, id]));

// --- Språk och lager -------------------------------------------------------

export const getLanguages = () => all('SELECT * FROM language ORDER BY sort');

// Med workId gäller innehåll och upphov (t.ex. översättarens namn) bara det verket.
export const getLayerCatalog = (workId = null) =>
  all(`SELECT c.*, l.name_sv AS lang_name, l.speech_lang, l.is_reconstruction, l.branch, l.year, l.sort AS lang_sort, t.description,
              EXISTS (SELECT 1 FROM stanza_text st JOIN stanza s ON s.id = st.stanza_id
                      WHERE st.lang = c.lang AND st.layer = c.layer ${workId ? 'AND s.work_id = $w' : ''}) AS has_content,
              (SELECT group_concat(DISTINCT src.short) FROM stanza_text st JOIN stanza s ON s.id = st.stanza_id JOIN source src ON src.id = st.source_id
               WHERE st.lang = c.lang AND st.layer = c.layer AND src.short IS NOT NULL ${workId ? 'AND s.work_id = $w' : ''}) AS source_credit
       FROM layer_catalog c
       JOIN language l ON l.code = c.lang
       JOIN layer_type t ON t.code = c.layer
       ORDER BY c.sort`, workId ? { $w: workId } : {}).map(c => ({ ...c, credit: c.source_credit?.replace(/,/g, ', ') || c.credit || null }));

export const getSources = () => all('SELECT * FROM source ORDER BY year');

// Språket för släktord (lemma_cognate): gränssnittsspråket om det har en släktordslista, annars närmaste i kedjan.
let cognateLangs = null;
export function cognateLang() {
  cognateLangs ??= all('SELECT DISTINCT lang FROM lemma_cognate').map(r => r.lang);
  return pickLang(cognateLangs.length ? cognateLangs : ['sv']);
}

// --- Verk -----------------------------------------------------------------

// Väljer en text per id: önskat språk, annars nästa i reservkedjan (se i18n.js).
function localized(rows, lang, idKey) {
  const by = new Map();
  const chain = langChain(lang);
  const rank = l => (chain.includes(l) ? chain.indexOf(l) : chain.length);
  for (const r of rows) {
    const cur = by.get(r[idKey]);
    if (!cur || rank(r.text_lang) < rank(cur.text_lang)) by.set(r[idKey], r);
  }
  return [...by.values()];
}

export function getWorks(lang) {
  const rows = all(
    `SELECT w.*, t.lang AS text_lang, t.title, t.subtitle, t.description
     FROM work w JOIN work_text t ON t.work_id = w.id ORDER BY w.sort`,
  );
  return localized(rows, lang, 'id').sort((a, b) => a.sort - b.sort);
}

export const getWork = (id, lang) => getWorks(lang).find(w => w.id === id) ?? null;

// --- Grupper och översikt -------------------------------------------------

export function getGroups(workId, lang) {
  const rows = all(
    `SELECT g.*, t.lang AS text_lang, t.title, t.description
     FROM stanza_group g JOIN group_text t ON t.group_id = g.id
     WHERE g.work_id = $w ORDER BY g.sort`,
    { $w: workId },
  );
  const groups = localized(rows, lang, 'id');
  const top = groups.filter(g => !g.parent_id).sort((a, b) => a.sort - b.sort);
  for (const g of top) g.children = groups.filter(c => c.parent_id === g.id).sort((a, b) => a.sort - b.sort);
  return top;
}

// Första raden per strof i originalet och i en översättning, för översiktskorten.
export function getStanzaList(workId, translationLang = 'sv', layer = 'literal') {
  return all(
    `SELECT s.number, s.group_id,
            (SELECT text FROM stanza_text WHERE stanza_id = s.id AND lang = 'non' AND layer = 'norm' LIMIT 1) AS original,
            (SELECT text FROM stanza_text WHERE stanza_id = s.id AND lang = 'is' AND layer = 'modern' LIMIT 1) AS modern,
            (SELECT text FROM stanza_text WHERE stanza_id = s.id AND lang = $tl
               ORDER BY CASE layer WHEN $layer THEN 0 WHEN 'literal' THEN 1 WHEN 'classic' THEN 2 ELSE 3 END LIMIT 1) AS translation,
            (SELECT group_concat(theme_id) FROM stanza_theme WHERE stanza_id = s.id) AS themes
     FROM stanza s WHERE s.work_id = $w ORDER BY s.number`,
    { $w: workId, $tl: translationLang, $layer: layer },
  ).map(r => ({
    ...r,
    original: (r.original ?? r.modern ?? '').split('\n')[0],
    translation: (r.translation ?? '').split('\n')[0],
    themes: r.themes ? r.themes.split(',') : [],
  }));
}

// --- En strof -------------------------------------------------------------

export function getStanza(workId, number, lang = 'sv') {
  const s = one(
    `SELECT s.*, f.name AS folio_name, f.image_path, fe.name AS folio_end_name, fe.image_path AS image_end_path,
            m.shelfmark, m.name AS manuscript_name, src.id AS image_source_id, src.title AS image_source,
            src.url AS image_source_url, src.license AS image_license
     FROM stanza s
     LEFT JOIN folio f ON f.id = s.folio_id
     LEFT JOIN folio fe ON fe.id = s.folio_end_id
     LEFT JOIN manuscript m ON m.id = f.manuscript_id
     LEFT JOIN source src ON src.id = m.source_id
     WHERE s.work_id = $w AND s.number = $n`,
    { $w: workId, $n: number },
  );
  if (!s) return null;
  s.texts = all(
    `SELECT st.lang, st.layer, st.status, st.text, src.id AS source_id, src.title AS source_title, src.short AS source_short,
            src.author AS source_author, src.year AS source_year, src.url AS source_url, src.license
     FROM stanza_text st JOIN source src ON src.id = st.source_id
     WHERE st.stanza_id = $id`,
    { $id: s.id },
  );
  const group = localized(
    all(
      `SELECT g.id, g.parent_id, t.lang AS text_lang, t.title FROM stanza_group g
       JOIN group_text t ON t.group_id = g.id WHERE g.id = $g`,
      { $g: s.group_id },
    ),
    lang,
    'id',
  )[0];
  s.group = group ?? null;
  s.speaker = s.speaker_id ? (getEntities(lang).find(e => e.id === s.speaker_id) ?? null) : null;
  s.count = one('SELECT max(number) AS n FROM stanza WHERE work_id = $w', { $w: workId }).n;
  s.themes = all('SELECT theme_id FROM stanza_theme WHERE stanza_id = $id', { $id: s.id }).map(r => r.theme_id);
  s.lines = getLines(s.id);
  s.audio = all('SELECT lang, layer, path, kind, reader FROM audio WHERE stanza_id = $id', { $id: s.id });
  s.regions = all(
    'SELECT f.name AS folio, r.x, r.y, r.w, r.h FROM stanza_region r JOIN folio f ON f.id = r.folio_id WHERE r.stanza_id = $id',
    { $id: s.id },
  );
  const lemmaIds = s.lines.flatMap(l => l.tokens.map(t => t.lemma_id)).filter(Boolean);
  s.lemmaForms = getLemmaForms(lemmaIds);
  s.lemmaTranslations = getLemmaTranslations(lemmaIds);
  s.lemmaEntities = getEntitiesForLemmas(lemmaIds, lang);
  s.lemmaHistoric = getLemmaHistoric(lemmaIds);
  // Släktord (med äldre former) på alla språk, och sammansatta ords delar.
  s.lemmaCognatesAll = getLemmaCognates(lemmaIds);
  s.lemmaCognates = new Map([...s.lemmaCognatesAll].map(([id, byLang]) => [id, byLang[cognateLang()]]).filter(([, c]) => c));
  s.compounds = getCompoundInfo(lemmaIds);
  s.lemmaZoega = new Map(
    lemmaIds.length
      ? all(
          `SELECT id, zoega_text FROM lemma WHERE zoega_text IS NOT NULL AND id IN (${idList([...new Set(lemmaIds)])})`,
          idParams([...new Set(lemmaIds)]),
        ).map(r => [r.id, r.zoega_text])
      : [],
  );
  s.themeList = getStanzaThemes(s.id, lang);
  return s;
}

// Historiska former per uppslagsord: Map(lemma_id -> { 'sv-old': { form, source }, … })
export function getLemmaHistoric(ids) {
  const out = new Map();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  for (const r of all(
    `SELECT lemma_id, lang, form, source FROM lemma_historic WHERE lemma_id IN (${idList(uniq)})`,
    idParams(uniq),
  )) {
    if (!out.has(r.lemma_id)) out.set(r.lemma_id, {});
    out.get(r.lemma_id)[r.lang] = { form: r.form, source: r.source };
  }
  return out;
}

// Alla böjningsformer (med analys) som uppslagsorden förekommer i i hela korpusen.
function getLemmaForms(ids) {
  const forms = new Map();
  if (!ids.length) return forms;
  const uniq = [...new Set(ids)];
  const rows = all(
    `SELECT lemma_id, norm, morph, count(*) AS n FROM token
     WHERE lemma_id IN (${idList(uniq)})
     GROUP BY lemma_id, lower(norm), morph ORDER BY lemma_id, n DESC, norm`,
    idParams(uniq),
  );
  for (const r of rows) {
    if (!forms.has(r.lemma_id)) forms.set(r.lemma_id, []);
    forms.get(r.lemma_id).push(r);
  }
  return forms;
}

// Versrader med ord, uppslagsord och glosor per språk (för ord-för-ord-lagren).
function getLines(stanzaId) {
  const rows = all(
    `SELECT l.line_no, l.norm AS line_norm, t.id AS token_id, t.pos, t.surface, t.norm, t.morph,
            t.lemma_id, t.note, le.headword_norm AS lemma, le.pos AS lemma_pos, le.homonym AS lemma_homonym, le.sense AS lemma_sense, g.lang, g.gloss
     FROM line l
     JOIN token t ON t.line_id = l.id
     LEFT JOIN lemma le ON le.id = t.lemma_id
     LEFT JOIN token_gloss g ON g.token_id = t.id
     WHERE l.stanza_id = $id
     ORDER BY l.line_no, t.pos`,
    { $id: stanzaId },
  );
  const lines = [];
  const tokens = new Map();
  for (const r of rows) {
    let line = lines[lines.length - 1];
    if (!line || line.line_no !== r.line_no) lines.push((line = { line_no: r.line_no, norm: r.line_norm, tokens: [] }));
    let tok = tokens.get(r.token_id);
    if (!tok) {
      tok = {
        id: r.token_id, surface: r.surface, norm: r.norm, morph: r.morph,
        lemma_id: r.lemma_id, lemma: r.lemma, lemma_pos: r.lemma_pos, lemma_homonym: r.lemma_homonym, lemma_sense: r.lemma_sense, note: r.note, gloss: {},
      };
      tokens.set(r.token_id, tok);
      line.tokens.push(tok);
    }
    if (r.lang) tok.gloss[r.lang] = r.gloss;
  }
  return lines;
}

// --- Sökning ----------------------------------------------------------------

// Varje ord i frågan blir ett prefixvillkor: "kärlek häst" → "karlek* hast*".
export function searchText(query, { workId = null, lang = null, limit = 200 } = {}) {
  const terms = fold(query).split(' ').filter(t => t.length > 1);
  if (!terms.length) return { terms, results: [] };
  const match = terms.map(t => `${t.replace(/"/g, '')}*`).join(' ');
  const rows = all(
    `SELECT s.work_id, s.number, f.lang, f.layer, st.text, st.source_id
     FROM search_fts f
     JOIN stanza s ON s.id = f.stanza_id
     JOIN stanza_text st ON st.stanza_id = s.id AND st.lang = f.lang AND st.layer = f.layer
                         AND st.source_id = f.source_id
     WHERE f.text_folded MATCH $m ${workId ? 'AND s.work_id = $w' : ''} ${lang ? 'AND f.lang = $l' : ''}
     ORDER BY s.work_id, s.number
     LIMIT $limit`,
    { $m: match, $w: workId, $l: lang, $limit: limit },
  );
  return { terms, results: rows };
}

// --- Ordbok -----------------------------------------------------------------

// Slår upp ett ord (valfri stavning/böjningsform) och returnerar matchande uppslagsord
// med förekomster och glosor.
export function lookupLemma(form) {
  const f = fold(form);
  const lemmas = all(
    `SELECT DISTINCT le.* FROM lemma le JOIN lemma_form lf ON lf.lemma_id = le.id
     WHERE lf.form_folded = $f`,
    { $f: f },
  );
  // Uppslagsord som stavas som sökordet först, sedan i bokstavsordning.
  lemmas.sort((a, b) => (fold(b.headword_norm) === f) - (fold(a.headword_norm) === f) || a.headword_norm.localeCompare(b.headword_norm) || (a.homonym ?? 0) - (b.homonym ?? 0));
  const tr = getLemmaTranslations(lemmas.map(l => l.id));
  for (const le of lemmas) {
    le.translations = tr.get(le.id) ?? {};
    le.cognate = one('SELECT word, note, hist_word, hist_period, hist_source FROM lemma_cognate WHERE lemma_id = $id AND lang = $lang', { $id: le.id, $lang: cognateLang() });
    le.compound = getCompoundInfo([le.id]);
    le.partOf = getCompoundsWith(le.id);
    le.historic = getLemmaHistoric([le.id]).get(le.id) ?? {};
    le.forms = all('SELECT DISTINCT form FROM lemma_form WHERE lemma_id = $id ORDER BY form', { $id: le.id }).map(r => r.form);
    le.variants = all('SELECT variant, note FROM lemma_variant WHERE lemma_id = $id ORDER BY variant', { $id: le.id });
    le.occurrences = all(
      `SELECT s.work_id, s.number, l.norm AS line, t.surface,
              max(CASE g.lang WHEN 'sv' THEN g.gloss END) AS sv,
              max(CASE g.lang WHEN 'da' THEN g.gloss END) AS da,
              max(CASE g.lang WHEN 'no' THEN g.gloss END) AS no,
              max(CASE g.lang WHEN 'en' THEN g.gloss END) AS en,
              max(CASE g.lang WHEN 'fo' THEN g.gloss END) AS fo
       FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
       LEFT JOIN token_gloss g ON g.token_id = t.id
       WHERE t.lemma_id = $id GROUP BY t.id ORDER BY s.work_id, s.number, l.line_no, t.pos`,
      { $id: le.id },
    );
  }
  return lemmas;
}

// Uppslagsord som börjar med en viss sträng (för ordbokens sökfält).
export const searchLemmas = (prefix, limit = 60) =>
  all(
    `SELECT le.headword_norm, le.pos, le.homonym, count(t.id) AS n FROM lemma le
     JOIN lemma_form lf ON lf.lemma_id = le.id LEFT JOIN token t ON t.lemma_id = le.id
     WHERE lf.form_folded LIKE $p GROUP BY le.id ORDER BY n DESC, le.headword_norm LIMIT $limit`,
    { $p: `${fold(prefix)}%`, $limit: limit },
  );

// De vanligaste uppslagsorden i alla texter: [{ id, headword_norm, pos, homonym, n, translations }],
// där translations är grundbetydelserna per språk.
export function getCommonLemmas(limit = 1000) {
  const rows = all(
    `SELECT le.id, le.headword_norm, le.pos, le.homonym, count(*) AS n FROM token t JOIN lemma le ON le.id = t.lemma_id
     GROUP BY le.id ORDER BY n DESC, le.headword_norm LIMIT $limit`,
    { $limit: limit },
  );
  const tr = getLemmaTranslations(rows.map(r => r.id));
  return rows.map(r => ({ ...r, translations: tr.get(r.id) ?? {} }));
}

// --- Teman ------------------------------------------------------------------

export function getThemes(lang = 'sv', workId = null) {
  const rows = all(
    `SELECT th.id, th.sort, t.lang AS text_lang, t.name, t.synonyms,
            (SELECT count(*) FROM stanza_theme st JOIN stanza s ON s.id = st.stanza_id
             WHERE st.theme_id = th.id ${workId ? 'AND s.work_id = $w' : ''}) AS n
     FROM theme th JOIN theme_text t ON t.theme_id = th.id ORDER BY th.sort`,
    { $w: workId },
  );
  return localized(rows, lang, 'id').sort((a, b) => a.sort - b.sort);
}

// Strofer med tema, med början i originalet och en översättning (språk och lager).
export function getTheme(id, lang = 'sv', transLang = lang, transLayer = 'literal') {
  const t = getThemes(lang).find(x => x.id === id);
  if (!t) return null;
  t.names = all('SELECT lang, name FROM theme_text WHERE theme_id = $id', { $id: id });
  t.stanzas = all(
    `SELECT s.work_id, s.number,
            (SELECT text FROM stanza_text WHERE stanza_id = s.id AND lang = 'non' AND layer = 'norm' LIMIT 1) AS original,
            (SELECT text FROM stanza_text WHERE stanza_id = s.id AND lang = $l AND layer = $layer LIMIT 1) AS literal
     FROM stanza_theme st JOIN stanza s ON s.id = st.stanza_id
     WHERE st.theme_id = $id ORDER BY s.work_id, s.number`,
    { $id: id, $l: transLang, $layer: transLayer },
  );
  return t;
}

// Teman vars namn eller synonymer (alla språk) börjar med något av sökorden.
export function searchThemes(query, lang = 'sv') {
  const terms = fold(query).split(' ').filter(t => t.length > 1);
  if (!terms.length) return [];
  const rows = all('SELECT theme_id, name, synonyms FROM theme_text');
  const hit = new Set();
  for (const r of rows) {
    const words = [r.name, ...(r.synonyms ?? '').split(',')].flatMap(w => fold(w).split(' '));
    if (terms.some(t => words.some(w => w.startsWith(t) || (w.length > 3 && t.startsWith(w))))) hit.add(r.theme_id);
  }
  return getThemes(lang).filter(t => hit.has(t.id));
}

export const getStanzaThemes = (stanzaId, lang = 'sv') =>
  localized(
    all(
      `SELECT th.id, th.sort, t.lang AS text_lang, t.name FROM stanza_theme st
       JOIN theme th ON th.id = st.theme_id JOIN theme_text t ON t.theme_id = th.id
       WHERE st.stanza_id = $id`,
      { $id: stanzaId },
    ),
    lang,
    'id',
  ).sort((a, b) => a.sort - b.sort);

// Grundbetydelser för uppslagsord: Map(lemma_id -> { sv, da, no, en, fo })
export function getLemmaTranslations(ids) {
  const out = new Map();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  const rows = all(
    `SELECT lemma_id, lang, translation FROM lemma_translation
     WHERE lemma_id IN (${idList(uniq)})`,
    idParams(uniq),
  );
  for (const r of rows) {
    if (!out.has(r.lemma_id)) out.set(r.lemma_id, {});
    out.get(r.lemma_id)[r.lang] = r.translation;
  }
  return out;
}


// --- Gränssnittet --------------------------------------------------------------

// Gränssnittsspråken i språkväljarens ordning, med reservordningen som lista.
export const getUiLanguages = () =>
  all('SELECT code, name_native, fallback FROM ui_language ORDER BY sort').map(l => ({ ...l, fallback: l.fallback.split(',') }));

// Alla gränssnittstexter på ett språk: Map(nyckel -> text).
export const getUiTexts = lang => new Map(all('SELECT key, text FROM ui_text WHERE lang = $l', { $l: lang }).map(r => [r.key, r.text]));

// Lagerväljarens förval: [{ id, layers: ['non:norm', …] }]; förvalet 'start' har inga lager (följer språket).
export const getLayerPresets = () =>
  all('SELECT id FROM layer_preset ORDER BY sort').map(p => ({
    id: p.id,
    layers: all("SELECT lang || ':' || layer AS k FROM layer_preset_item WHERE preset_id = $id ORDER BY sort", { $id: p.id }).map(r => r.k),
  }));

// Uttalsguidens bokstäver: [{ letters, ipa, desc_key, example }].
export const getPronunciation = () => all('SELECT letters, ipa, desc_key, example FROM pronunciation_sound ORDER BY sort');

// Släktord per uppslagsord och språk: Map(lemma_id -> { sv: { word, note, hist_word, hist_period, hist_source }, … }).
// hist_word är ett äldre släktord som inte längre används (när word saknas).
export function getLemmaCognates(ids) {
  const out = new Map();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  for (const r of all(`SELECT lemma_id, lang, word, note, hist_word, hist_period, hist_source FROM lemma_cognate WHERE lemma_id IN (${idList(uniq)})`, idParams(uniq))) {
    if (!out.has(r.lemma_id)) out.set(r.lemma_id, {});
    out.get(r.lemma_id)[r.lang] = r;
  }
  return out;
}

// Delarna i sammansatta ord: Map(lemma_id -> [{ part_no, form, morph, id, headword, homonym, pos, notes: { sv: … } }]).
export function getCompoundParts(ids) {
  const out = new Map();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  const rows = all(
    `SELECT p.lemma_id, p.part_no, p.form, p.morph, le.id, le.headword_norm AS headword, le.homonym, le.pos
     FROM lemma_part p JOIN lemma le ON le.id = p.part_lemma_id WHERE p.lemma_id IN (${idList(uniq)}) ORDER BY p.lemma_id, p.part_no`,
    idParams(uniq),
  );
  const notes = all(`SELECT lemma_id, part_no, lang, note FROM lemma_part_note WHERE lemma_id IN (${idList(uniq)})`, idParams(uniq));
  for (const r of rows) {
    const part = { ...r, notes: Object.fromEntries(notes.filter(n => n.lemma_id === r.lemma_id && n.part_no === r.part_no).map(n => [n.lang, n.note])) };
    if (!out.has(r.lemma_id)) out.set(r.lemma_id, []);
    out.get(r.lemma_id).push(part);
  }
  return out;
}

// Sammansatta ord som ett uppslagsord ingår i.
export const getCompoundsWith = lemmaId =>
  all(
    `SELECT DISTINCT le.headword_norm AS headword, le.homonym, le.pos FROM lemma_part p JOIN lemma le ON le.id = p.lemma_id
     WHERE p.part_lemma_id = $id ORDER BY le.headword_norm`,
    { $id: lemmaId },
  );

// Allt som behövs för att förklara sammansatta ord: delarna med översättningar och släktord.
export function getCompoundInfo(ids) {
  const parts = getCompoundParts(ids);
  const partIds = [...parts.values()].flat().map(p => p.id);
  return { parts, translations: getLemmaTranslations(partIds), cognates: getLemmaCognates(partIds) };
}

// --- Lärverktyg -------------------------------------------------------------

// Uppslagsord i frekvensordning med översättningar och ett exempel ur texten.
export function getFlashDeck(limit = 300) {
  return all(
    `SELECT le.id, le.headword_norm AS lemma, le.pos, le.homonym, count(t.id) AS n,
            (SELECT translation FROM lemma_translation WHERE lemma_id = le.id AND lang = 'sv') AS sv,
            (SELECT word FROM lemma_cognate WHERE lemma_id = le.id AND lang = '${cognateLang()}') AS cognate,
            (SELECT note FROM lemma_cognate WHERE lemma_id = le.id AND lang = '${cognateLang()}') AS cognate_note,
            (SELECT hist_word FROM lemma_cognate WHERE lemma_id = le.id AND lang = '${cognateLang()}') AS cognate_hist,
            (SELECT hist_period FROM lemma_cognate WHERE lemma_id = le.id AND lang = '${cognateLang()}') AS cognate_hist_period,
            (SELECT translation FROM lemma_translation WHERE lemma_id = le.id AND lang = 'da') AS da,
            (SELECT translation FROM lemma_translation WHERE lemma_id = le.id AND lang = 'no') AS no,
            (SELECT translation FROM lemma_translation WHERE lemma_id = le.id AND lang = 'en') AS en,
            (SELECT translation FROM lemma_translation WHERE lemma_id = le.id AND lang = 'fo') AS fo,
            (SELECT l.norm || '|' || s.number || '|' || s.work_id FROM token t2 JOIN line l ON l.id = t2.line_id JOIN stanza s ON s.id = l.stanza_id
             WHERE t2.lemma_id = le.id ORDER BY s.id LIMIT 1) AS example
     FROM lemma le JOIN token t ON t.lemma_id = le.id
     WHERE le.pos NOT IN ('prt', 'pn')
     GROUP BY le.id ORDER BY n DESC LIMIT $limit`,
    { $limit: limit },
  ).map(r => {
    const [line, number, work] = (r.example ?? '||').split('|');
    return { ...r, exampleLine: line, exampleStanza: Number(number), exampleWork: work };
  });
}

// Slumpvisa ord ur texten för quiz, med kontext och glosor.
export function getQuizPool() {
  return all(
    `SELECT t.id, t.surface, t.norm, t.morph, le.headword_norm AS lemma, le.pos, le.homonym, l.norm AS line, s.number, s.work_id,
            (SELECT word FROM lemma_cognate WHERE lemma_id = le.id AND lang = '${cognateLang()}') AS cognate,
            max(CASE g.lang WHEN 'sv' THEN g.gloss END) AS sv, max(CASE g.lang WHEN 'da' THEN g.gloss END) AS da,
            max(CASE g.lang WHEN 'no' THEN g.gloss END) AS no, max(CASE g.lang WHEN 'en' THEN g.gloss END) AS en,
            max(CASE g.lang WHEN 'fo' THEN g.gloss END) AS fo
     FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
     JOIN lemma le ON le.id = t.lemma_id JOIN token_gloss g ON g.token_id = t.id
     WHERE le.pos IN ('n', 'v', 'a', 'adv')
     GROUP BY t.id`,
  );
}

// Statistik över morfologiska kategorier med exempel (grammatiköversikten).
// Böjningsmönster (tabellerna paradigm och paradigm_form) i den form paradigm-table.js visar:
// { lemma, pos, gender, weak, strong, pp, noun|person|verb: { rad: [former] }, gendered: { numerus: { genus: [former] } } }.
const ROW_ORDER = ['sg', 'du', 'pl', 'pres', 'pret'];
function paradigmsWhere(where = '', params = {}) {
  const ps = all(
    `SELECT p.*, le.headword_norm AS lemma, le.pos FROM paradigm p JOIN lemma le ON le.id = p.lemma_id ${where} ORDER BY p.sort`,
    params,
  );
  return ps.map(p => {
    const out = { lemma: p.lemma, pos: p.pos, gender: p.gender, weak: !!p.weak, strong: !!p.strong, pp: p.pp };
    const cells = all('SELECT row, col, form FROM paradigm_form WHERE lemma_id = $id ORDER BY col', { $id: p.lemma_id });
    const rows = [...new Set(cells.map(c => c.row))].sort((a, b) => ROW_ORDER.indexOf(a.split('.')[0]) - ROW_ORDER.indexOf(b.split('.')[0]));
    for (const row of rows) {
      const forms = cells.filter(c => c.row === row).map(c => c.form);
      if (p.kind === 'gendered') {
        const [num, g] = row.split('.');
        ((out.gendered ??= {})[num] ??= {})[g] = forms;
      } else (out[p.kind] ??= {})[row] = forms;
    }
    return out;
  });
}
export const getParadigms = () => paradigmsWhere();
export const getParadigm = lemmaId => paradigmsWhere('WHERE p.lemma_id = $id', { $id: lemmaId })[0] ?? null;

// Böjningen för ett uppslagsord (härledd, tabellerna inflection och inflection_form) i samma form som
// getParadigm, med de belagda cellerna (attested: Set av 'rad|kolumn') och grunden (basis).
export function getInflection(lemmaId) {
  const p = one('SELECT i.*, le.headword_norm AS lemma, le.pos FROM inflection i JOIN lemma le ON le.id = i.lemma_id WHERE i.lemma_id = $id', { $id: lemmaId });
  if (!p) return null;
  const out = { lemma: p.lemma, pos: p.pos, gender: p.gender, weak: !!p.weak, strong: !!p.strong, pp: p.pp, basis: p.basis, attested: new Set() };
  const cells = all('SELECT row, col, form, attested FROM inflection_form WHERE lemma_id = $id ORDER BY col', { $id: lemmaId });
  const rows = [...new Set(cells.map(c => c.row))].sort((a, b) => ROW_ORDER.indexOf(a.split('.')[0]) - ROW_ORDER.indexOf(b.split('.')[0]));
  for (const row of rows) {
    const forms = [];
    for (const c of cells.filter(x => x.row === row)) {
      forms[c.col] = c.form;
      if (c.attested) out.attested.add(`${row}|${c.col}`);
    }
    if (p.kind === 'gendered') {
      const [num, g] = row.split('.');
      ((out.gendered ??= {})[num] ??= {})[g] = forms;
    } else (out[p.kind] ??= {})[row] = forms;
  }
  return out;
}

// Exempel ur texterna för ett uppslagsords böjningsformer: en versrad per form och böjning, med radens
// översättning (rad för rad) på det språk som ligger närmast `lang`.
export function getInflectionExamples(lemmaId, lang = 'sv', limit = 16) {
  const seen = new Set();
  const out = [];
  const rows = all(
    `SELECT t.norm, t.surface, t.morph, l.norm AS line, l.line_no, s.id AS stanza_id, s.work_id, s.number
     FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
     WHERE t.lemma_id = $id AND t.morph IS NOT NULL ORDER BY s.work_id, s.number, l.line_no`,
    { $id: lemmaId },
  );
  for (const r of rows) {
    const key = `${r.norm.toLowerCase()}|${r.morph}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const lines = all(`SELECT lang, text FROM stanza_text WHERE stanza_id = $s AND layer = 'lines'`, { $s: r.stanza_id });
    const tl = pickLang(lines.map(x => x.lang), lang);
    const text = lines.find(x => x.lang === tl)?.text.split('\n')[r.line_no - 1]?.split(' ¦ ')[0] ?? null;
    out.push({ ...r, translation: text, translationLang: text ? tl : null });
    if (out.length >= limit) break;
  }
  return out;
}

export function getMorphExamples() {
  return all(
    `SELECT t.morph, le.pos, count(*) AS n, group_concat(DISTINCT t.norm) AS forms
     FROM token t JOIN lemma le ON le.id = t.lemma_id WHERE t.morph IS NOT NULL
     GROUP BY le.pos, t.morph ORDER BY le.pos, n DESC`,
  );
}

// Grammatikkursen: för varje morfologisk kategori antal förekomster och de första exemplen,
// sorterat efter var i texten kategorin först förekommer.
export function getCourse(codes) {
  return codes
    .map(code => {
      const p = { $p: `%.${code}.%` };
      const n = one("SELECT count(*) AS n FROM token WHERE ('.' || morph || '.') LIKE $p", p).n;
      const examples = all(
        `SELECT s.id AS stanza_id, s.work_id, s.number, l.norm AS line, t.surface, le.headword_norm AS lemma, le.homonym
         FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
         LEFT JOIN lemma le ON le.id = t.lemma_id
         WHERE ('.' || t.morph || '.') LIKE $p ORDER BY s.id, l.line_no, t.pos LIMIT 4`,
        p,
      );
      return { code, n, examples, first: examples[0]?.number ?? Infinity, order: examples[0]?.stanza_id ?? Infinity };
    })
    .filter(x => x.n)
    .sort((a, b) => a.order - b.order);
}

// Förgenererat uttal av ett enskilt ord (audio/ord/), eller null.
export const getWordAudio = word => one('SELECT path FROM word_audio WHERE key = $k', { $k: wordAudioKey(word) })?.path ?? null;

export const getStanzaCount = workId => one('SELECT max(number) AS n FROM stanza WHERE work_id = $w', { $w: workId })?.n ?? 0;

// --- Register -------------------------------------------------------------------

export function getEntities(lang = 'sv') {
  return localized(
    all(`SELECT e.id, e.kind, e.sort, t.lang AS text_lang, t.name, t.description
         FROM entity e JOIN entity_text t ON t.entity_id = e.id`),
    lang,
    'id',
  ).sort((a, b) => a.sort - b.sort);
}

export function getEntity(id, lang = 'sv') {
  const e = getEntities(lang).find(x => x.id === id);
  if (!e) return null;
  e.forms = all(
    `SELECT DISTINCT le.headword_norm, le.homonym FROM entity_lemma el JOIN lemma le ON le.id = el.lemma_id WHERE el.entity_id = $id`,
    { $id: id },
  );
  e.occurrences = all(
    `SELECT s.work_id, s.number, l.norm AS line, t.surface
     FROM entity_lemma el JOIN token t ON t.lemma_id = el.lemma_id
     JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id
     WHERE el.entity_id = $id ORDER BY s.work_id, s.number, l.line_no`,
    { $id: id },
  );
  return e;
}

// Map(lemma_id -> { id, name, description }) för uppslagsorden i en strof (tooltip).
export function getEntitiesForLemmas(ids, lang = 'sv') {
  const out = new Map();
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  const names = new Map(getEntities(lang).map(e => [e.id, e]));
  const rows = all(
    `SELECT entity_id, lemma_id FROM entity_lemma WHERE lemma_id IN (${idList(uniq)})`,
    idParams(uniq),
  );
  for (const r of rows) out.set(r.lemma_id, names.get(r.entity_id));
  return out;
}
