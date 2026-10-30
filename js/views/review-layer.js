// Granskning per språk och lager: en infödd talare går igenom ett lager i taget och godkänner
// varje post eller skriver ett förslag. Posterna sparas i webbläsaren och exporteras som TSV;
// tools/apply-review.mjs för in förslagen i innehållsfilerna. ?lager=alla ger den gamla översikten.
import { getStanza, getStanzaCount } from '../db.js';
import { readStore, writeStore } from '../storage.js';
import { h, mount, icon, rich, download } from '../dom.js';
import { href } from '../router.js';
import { t, uiLang, langName, layerName, uiLanguages } from '../i18n.js';
import { tsvEscape, parseTsv } from '../tsv.js';
import { setTitle, setActiveNav, workParam, workPicker, routeWith } from './common.js';
import { overviewView } from './review.js';

const STORE = 'review.v2';
// Granskningen gäller gränssnittsspråken (alla har textkritik, förklaringar m.m.).
const reviewLangs = () => uiLanguages().map(l => l.code);
const REVIEW_LAYERS = ['lines', 'wfw', 'literal', 'explain', 'textnote', 'modern'];
export const REVIEW_COLS = ['reviewer', 'work', 'lang', 'layer', 'stanza', 'line', 'status', 'original', 'suggestion', 'original_exp', 'suggestion_exp', 'comment', 'updated', 'lemmas'];
const FIELD = { original_exp: 'originalExp', suggestion_exp: 'suggestionExp' };

function load() {
  const st = { reviewer: '', items: {}, ...readStore(STORE, {}) };
  // Poster från tiden då appen bara hade Hávamál saknar verket i nyckeln.
  for (const k of Object.keys(st.items))
    if (k.split('|').length === 4) {
      st.items[`havamal|${k}`] = st.items[k];
      delete st.items[k];
    }
  return st;
}
const store = load();
const persist = () => writeStore(STORE, store);
const itemKey = (work, lang, layer, n, line) => `${work}|${lang}|${layer}|${n}|${line}`;

// Granskningsposterna för en strof i valt språk och lager.
function itemsFor(s, lang, layer) {
  const text = s.texts.find(x => x.lang === lang && x.layer === layer)?.text ?? '';
  if (layer === 'lines')
    return text
      ? text.split('\n').map((row, i) => {
          const [ety, exp = ''] = row.split(' ¦ ');
          return { line: i + 1, source: s.lines[i]?.norm ?? '', original: ety, originalExp: exp };
        })
      : [];
  if (layer === 'wfw')
    return s.lines
      .map((l, i) => ({
        line: i + 1,
        source: l.norm,
        original: l.tokens.map(tok => (tok.gloss[lang] ?? '?').replace(/ /g, '_')).join(' '),
        words: l.tokens.length,
        // samma nyckel som i glosfilerna, med ~homonym (marr~hav.n)
        lemmas: l.tokens.map(tok => (tok.lemma ? `${tok.lemma.replace(/ /g, '_')}${tok.lemma_sense ? `~${tok.lemma_sense}` : ''}.${tok.lemma_pos ?? ''}` : '-')).join(' '),
      }))
      .filter(it => it.original.split(' ').some(w => w !== '?'));
  return text ? [{ line: 0, source: '', original: text }] : [];
}

// Lager som finns för ett språk.
function layersFor(s, lang) {
  return REVIEW_LAYERS.filter(layer =>
    layer === 'wfw' ? s.lines.some(l => l.tokens.some(tok => tok.gloss[lang])) : s.texts.some(x => x.lang === lang && x.layer === layer),
  );
}

function exportTsv() {
  const rows = [REVIEW_COLS.join('\t')];
  for (const [k, it] of Object.entries(store.items).sort()) {
    if (!it.status) continue;
    const [work, lang, layer, stanza, line] = k.split('|');
    const rec = { ...it, reviewer: it.reviewer || store.reviewer, work, lang, layer, stanza, line, updated: it.updated ? new Date(it.updated).toISOString() : '' };
    rows.push(REVIEW_COLS.map(c => tsvEscape(rec[FIELD[c] ?? c])).join('\t'));
  }
  const name = (store.reviewer || 'granskare').replace(/[^\p{L}\p{N}]+/gu, '-');
  download(`granskning-${name}.tsv`, new Blob([rows.join('\n') + '\n'], { type: 'text/tab-separated-values' }));
}

// Import: slå ihop en exporterad fil (nyaste ändringen vinner).
async function importTsv(file, defaultWork) {
  let n = 0;
  for (const r of parseTsv(await file.text())) {
    if (!r.lang || !r.layer || !r.stanza || !r.status) continue;
    const k = itemKey(r.work || defaultWork, r.lang, r.layer, r.stanza, r.line || 0);
    const updated = Date.parse(r.updated) || Date.now();
    if (store.items[k]?.updated > updated) continue;
    store.items[k] = Object.fromEntries(REVIEW_COLS.filter(c => !['work', 'lang', 'layer', 'stanza', 'line'].includes(c)).map(c => [FIELD[c] ?? c, r[c]]));
    store.items[k].updated = updated;
    n++;
  }
  persist();
  return n;
}

export function reviewView(params, query = {}) {
  if (query.lager === 'alla') return overviewView(query);
  const work = workParam(query);
  const count = getStanzaCount(work);
  const lang = reviewLangs().includes(query.sprak) ? query.sprak : reviewLangs().includes(uiLang()) ? uiLang() : 'sv';
  const layers = layersFor(getStanza(work, 1, uiLang()), lang);
  const layer = layers.includes(query.lager) ? query.lager : layers[0];
  const number = Math.min(count, Math.max(1, Number(query.n) || 1));
  const s = getStanza(work, number, uiLang());
  setTitle(t('review.title', { n: number }));
  setActiveNav('learn');
  const { link, go } = routeWith('/granska', { verk: work, sprak: lang, lager: layer, n: number });
  const items = itemsFor(s, lang, layer);
  const prefix = `${work}|${lang}|${layer}|`;
  const done = Object.entries(store.items).filter(([k, v]) => k.startsWith(prefix) && v.status).length;
  const edits = Object.entries(store.items).filter(([k, v]) => k.startsWith(prefix) && v.status === 'edit').length;

  const card = it => {
    const k = itemKey(work, lang, layer, number, it.line);
    const cur = () => store.items[k] ?? {};
    const save = patch => {
      store.items[k] = { original: it.original, originalExp: it.originalExp, lemmas: it.lemmas, ...cur(), reviewer: store.reviewer, ...patch, updated: Date.now() };
      persist();
    };
    const st = cur();
    const big = layer === 'lines' || !it.line;
    const sug = h(big ? 'textarea' : 'input', { rows: layer === 'lines' ? 2 : 6, oninput: e => save({ status: 'edit', suggestion: e.target.value }) });
    sug.value = st.suggestion || it.original;
    const exp = layer === 'lines' && h('textarea', { rows: 4, oninput: e => save({ status: 'edit', suggestionExp: e.target.value }) });
    if (exp) exp.value = st.suggestionExp || it.originalExp;
    const comment = h('textarea', { rows: 2, oninput: e => save({ comment: e.target.value }) });
    comment.value = st.comment ?? '';
    const form = h('div.rv-form', { hidden: st.status !== 'edit' },
      h('label', h('span', t('review.suggestion')), sug),
      exp && h('label', h('span', t('review.suggestionExp')), exp),
      layer === 'wfw' && h('p.muted', t('review.wfwHint', { n: it.words })),
      h('label', h('span', t('review.itemComment')), comment),
    );
    const el = h(`div.rv-item${st.status ? `.rv-${st.status}` : ''}`,
      it.source && h('div.medieval.rv-source', it.source),
      h('div.rv-original',
        layer === 'lines' ? [h('div.line-ety', it.original), it.originalExp && h('div.line-exp', rich(it.originalExp))]
          : layer === 'wfw' ? it.original.replace(/_/g, ' ')
            : h('p', { style: 'white-space: pre-line' }, rich(it.original))),
      h('div.rv-actions',
        h('button.btn', { type: 'button', onclick: () => {
          save({ status: 'ok', suggestion: '', suggestionExp: '' });
          el.className = 'rv-item rv-ok';
          form.hidden = true;
        } }, `✓ ${t('review.itemOk')}`),
        h('button.btn', { type: 'button', onclick: () => {
          save({ status: 'edit', suggestion: sug.value, suggestionExp: exp ? exp.value : undefined });
          el.className = 'rv-item rv-edit';
          form.hidden = false;
          sug.focus();
        } }, `✎ ${t('review.itemEdit')}`),
        st.status && h('button.btn', { type: 'button', onclick: () => { delete store.items[k]; persist(); go({}); } }, t('review.undo')),
      ),
      form,
    );
    return el;
  };

  const approveRest = () => {
    for (const it of items) {
      const k = itemKey(work, lang, layer, number, it.line);
      if (!store.items[k]?.status)
        store.items[k] = { status: 'ok', original: it.original, originalExp: it.originalExp, lemmas: it.lemmas, reviewer: store.reviewer, updated: Date.now() };
    }
    persist();
    go({ n: Math.min(count, number + 1) });
  };

  const fileInput = h('input', { type: 'file', accept: '.tsv,text/tab-separated-values', hidden: true, onchange: async e => {
    const n = e.target.files[0] ? await importTsv(e.target.files[0], work) : 0;
    alert(t('review.imported', { n }));
    go({});
  } });
  const reviewer = h('input', { type: 'text', autocomplete: 'name', oninput: e => { store.reviewer = e.target.value; persist(); } });
  reviewer.value = store.reviewer;

  mount(
    h('section.review',
      h('header.page-head',
        h('h1', t('review.heading')),
        h('p.lede', t('review.intro')),
        h('p.muted.consent', rich(t('review.consent'))),
        h('div.rv-settings',
          h('label', h('span', t('review.reviewer')), reviewer),
          workPicker(work, w => go({ verk: w, lager: null, n: 1 })),
          h('label', h('span', t('review.lang')),
            h('select', { onchange: e => go({ sprak: e.target.value, lager: null, n: 1 }) },
              reviewLangs().map(c => h('option', { value: c, selected: c === lang }, langName(c))))),
          h('label', h('span', t('review.layer')),
            h('select', { onchange: e => go({ lager: e.target.value, n: e.target.value === 'alla' ? number : 1 }) },
              layers.map(c => h('option', { value: c, selected: c === layer }, layerName(c))),
              h('option', { value: 'alla' }, t('review.overview')))),
        ),
        h('p.muted', t('review.layerProgress', { done, edits })),
        h('div.stanza-nav',
          h('a.icon-btn', { href: number > 1 ? link({ n: number - 1 }) : null, 'aria-label': t('common.prev') }, icon('left')),
          h('h2', t('common.stanza', { n: number })),
          h('a.icon-btn', { href: number < count ? link({ n: number + 1 }) : null, 'aria-label': t('common.next') }, icon('right')),
          h('span.spacer'),
          h('a.btn', { href: href(`/w/${work}/${number}`) }, t('review.open')),
          h('button.btn', { type: 'button', onclick: exportTsv }, t('review.export')),
          h('button.btn', { type: 'button', onclick: () => fileInput.click() }, t('review.import')),
          fileInput,
        ),
      ),
      !['lines', 'wfw'].includes(layer) && h('section.layer.rv-norm',
        h('div.text.medieval', { style: 'white-space: pre-line' }, s.texts.find(x => x.lang === 'non' && x.layer === 'norm')?.text ?? '')),
      items.length ? h('div.rv-list', items.map(card)) : h('p.muted', t('review.nothing')),
      h('div.flash-buttons', h('button.btn.btn-primary', { type: 'button', onclick: approveRest }, t('review.approveRest'))),
    ),
  );
}
