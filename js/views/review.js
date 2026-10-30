// Granskning av AI-utkast: gå igenom strof för strof, godkänn eller kommentera, och exportera
// resultatet som TSV (förs in i databasen med tools/apply-review.mjs).
import { getStanza, getStanzaCount } from '../db.js';
import { readStore, writeStore } from '../storage.js';
import { h, mount, icon, rich, download } from '../dom.js';
import { href, navigate } from '../router.js';
import { posName, describeMorph, headword } from '../grammar.js';
import { t, uiLang, langName, layerLabel, pickLang } from '../i18n.js';
import { STUDY_LANGS } from '../state.js';
import { tsvEscape } from '../tsv.js';
import { setTitle, setActiveNav, workParam, workPicker } from './common.js';

const STORE = 'review.v1';
const LANGS = STUDY_LANGS;
const HIST = ['urn-old', 'no-old', 'svr-old', 'sv-old', 'da-old', 'gut-old', 'en-old'];

// Nycklar 'verk|strof'; poster från tiden då appen bara hade Hávamál har bara strofnumret.
function load() {
  const st = readStore(STORE, {});
  for (const k of Object.keys(st))
    if (!k.includes('|')) {
      st[`havamal|${k}`] = st[k];
      delete st[k];
    }
  return st;
}
const state = load();
const persist = () => writeStore(STORE, state);

function exportTsv() {
  const rows = ['work\tstanza\tstatus\tcomment\tupdated'];
  const entries = Object.entries(state).map(([k, r]) => [...k.split('|'), r]);
  for (const [work, n, r] of entries.sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]))
    if (r.status || r.comment) rows.push([work, n, r.status ?? '', tsvEscape(r.comment), r.updated ? new Date(r.updated).toISOString() : ''].join('\t'));
  download('granskning.tsv', new Blob([rows.join('\n') + '\n'], { type: 'text/tab-separated-values' }));
}

export function overviewView(query) {
  const work = workParam(query);
  const count = getStanzaCount(work);
  const number = Math.min(count, Math.max(1, Number(query.n) || firstUnreviewed(work, count)));
  const s = getStanza(work, number, uiLang());
  setTitle(t('review.title', { n: number }));
  setActiveNav('learn');
  const r = (state[`${work}|${number}`] ??= {});
  const mine = Object.entries(state).filter(([k]) => k.startsWith(`${work}|`)).map(([, x]) => x);
  const done = mine.filter(x => x.status === 'ok').length;
  const flagged = mine.filter(x => x.status === 'fix').length;
  const text = (lang, layer) => s.texts.find(x => x.lang === lang && x.layer === layer)?.text ?? '';
  const noteLang = pickLang([...LANGS, 'is'].filter(c => text(c, 'textnote')), uiLang());
  // Rad-för-rad-lagret: valt språk (?rl=), annars gränssnittsspråket eller närmaste i kedjan.
  const linesLangs = LANGS.filter(c => text(c, 'lines'));
  const linesLang = linesLangs.includes(query.rl) ? query.rl : pickLang(linesLangs, uiLang());

  const setStatus = status => {
    r.status = status;
    r.updated = Date.now();
    persist();
    navigate('/granska', { verk: work, lager: 'alla', n: number < count ? number + 1 : number, rl: query.rl });
  };

  mount(
    h('section.review',
      h('header.page-head',
        h('h1', t('review.heading')),
        h('p.lede', t('review.lede'), ' ', h('a', { href: href('/granska', { verk: work }) }, t('review.byLayer'))),
        h('div.rv-settings', workPicker(work, w => navigate('/granska', { verk: w, lager: 'alla' }))),
        h('p', h('progress', { max: count, value: done, 'aria-label': t('review.heading') }), ` ${t('review.progress', { done, flagged, count })}`),
        h('div.stanza-nav',
          h('a.icon-btn', { href: number > 1 ? href('/granska', { verk: work, lager: 'alla', n: number - 1, rl: query.rl }) : null, 'aria-label': t('common.prev') }, icon('left')),
          h('h2', t('common.stanza', { n: number }), r.status && h('span.badge', ` ${r.status === 'ok' ? t('review.ok') : t('review.fix')}`)),
          h('a.icon-btn', { href: number < count ? href('/granska', { verk: work, lager: 'alla', n: number + 1, rl: query.rl }) : null, 'aria-label': t('common.next') }, icon('right')),
          h('span.spacer'),
          h('a.btn', { href: href(`/w/${work}/${number}`) }, t('review.open')),
          h('button.btn', { type: 'button', onclick: exportTsv }, t('review.export')),
        ),
      ),
      h('section.layer',
        h('h3', t('review.dipl')),
        h('p.medieval', text('non', 'dipl').split(/(\{[^}]*\})/).map(x => (x.startsWith('{') ? h('i.exp', x.slice(1, -1)) : x))),
        h('h3', t('review.words')),
        h('div.review-table-wrap',
          h('table.source-table.review-table',
            h('thead', h('tr', h('th', t('review.word')), h('th', t('review.lemma')), h('th', t('review.morph')), LANGS.map(c => h('th', langName(c))))),
            h('tbody',
              s.lines.flatMap((l, li) => [
                h('tr.review-line', h('td', { colspan: 3 + LANGS.length }, h('span.medieval', l.norm))),
                ...l.tokens.map(tok =>
                  h('tr',
                    h('td.medieval', tok.norm),
                    h('td', h('span.medieval', headword(tok.lemma, tok.lemma_homonym)), ' ', h('span.muted', posName(tok.lemma_pos))),
                    h('td.muted', describeMorph(tok.morph).join(', ')),
                    LANGS.map(c => h('td', tok.gloss[c] ?? '')),
                  ),
                ),
                // anteckningar till granskaren (t.ex. andra möjliga analyser i glosförslag)
                ...l.tokens.filter(tok => tok.note).map(tok => h('tr.review-note', h('td.muted', { colspan: 3 + LANGS.length }, h('span.medieval', tok.norm), `: ${tok.note}`))),
              ]),
            ),
          ),
        ),
        h('h3', t('review.literal')),
        h('dl.lemma-tr', LANGS.filter(c => text(c, 'literal')).map(c => [h('dt', langName(c)), h('dd', text(c, 'literal'))])),
        h('h3', t('review.explain')),
        h('dl.lemma-tr', [...LANGS, 'is'].filter(c => text(c, 'explain')).map(c => [h('dt', langName(c)), h('dd', text(c, 'explain'))])),
        noteLang && [h('h3', t('review.textnote')), h('p', text(noteLang, 'textnote'))],
        // Rad för rad (etymologiskt): versrad, översättning och förklaring – på gränssnittsspråket om det finns.
        linesLang && [
          h('h3', layerLabel({ lang: linesLang, layer: 'lines' })),
          linesLangs.length > 1 && h('label.review-lines-lang',
            h('span.muted', `${t('review.linesLang')} `),
            h('select', { onchange: e => { location.hash = href('/granska', { verk: work, lager: 'alla', n: number, rl: e.target.value }); } },
              linesLangs.map(c => h('option', { value: c, selected: c === linesLang }, langName(c)))),
          ),
          h('ol.line-list', s.lines.map((l, i) => {
            const [ety, exp] = (text(linesLang, 'lines').split('\n')[i] ?? '').split(' ¦ ');
            return h('li.line-item', h('div.medieval', l.norm), h('div.line-ety', ety ?? ''), exp && h('div.line-exp', rich(exp)));
          })),
        ],
        // Historiska språkformer (rekonstruktioner), äldst först.
        h('h3', t('review.historic')),
        h('dl.lemma-tr', HIST.filter(c => text(c, 'old')).map(c => [h('dt', langName(c)), h('dd.medieval', { style: 'white-space: pre-line' }, text(c, 'old'))])),
      ),
      h('label.review-comment',
        h('span', t('review.comment')),
        h('textarea', { rows: 4, oninput: e => { r.comment = e.target.value; r.updated = Date.now(); persist(); } }, r.comment ?? ''),
      ),
      h('div.flash-buttons',
        h('button.btn', { type: 'button', onclick: () => setStatus('fix') }, t('review.needsFix')),
        h('button.btn.btn-primary', { type: 'button', onclick: () => setStatus('ok') }, t('review.approve')),
      ),
    ),
  );
}

function firstUnreviewed(work, count) {
  for (let n = 1; n <= count; n++) if (!state[`${work}|${n}`]?.status) return n;
  return 1;
}
