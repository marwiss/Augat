// Ordbok: uppslagsord med former, ordklass, översättningar, Zoëga och alla förekomster med glosor.
import { lookupLemma, searchLemmas, getCommonLemmas, cognateLang, getInflection, getInflectionExamples } from '../db.js';
import { h, mount, icon, rich } from '../dom.js';
import { href, navigate } from '../router.js';
import { posName, headword, describeMorph } from '../grammar.js';
import { t, langChain, langName, langNameInline, uiLang, pickLang } from '../i18n.js';
import { cognateView, compoundExplanation } from '../components/cognate.js';
import { STUDY_LANGS } from '../state.js';
import { setTitle, setActiveNav, readableWorks, stanzaRef } from './common.js';
import { wordButton } from '../components/speech.js';
import { paradigmTable } from '../components/paradigm-table.js';

// Historiska språkformer, äldst först.
const HIST = ['urn-old', 'svr-old', 'sv-old', 'da-old', 'gut-old'];

// Glosspråken, med gränssnittsspråkets närmaste först.
const glossLangs = () => {
  const chain = langChain();
  return [...STUDY_LANGS].sort((a, b) => (chain.indexOf(a) + 1 || 99) - (chain.indexOf(b) + 1 || 99));
};

export function lexiconView({ form }, query = {}) {
  setTitle(form ? t('lexicon.titleQ', { q: form }) : t('lexicon.title'));
  setActiveNav('lexicon');
  const langs = glossLangs();

  const input = h('input.search-input', { type: 'search', value: form ?? query.q ?? '', placeholder: t('lexicon.placeholder'), 'aria-label': t('lexicon.word'), autofocus: true });
  const form_ = h('form.search-form', {
    role: 'search',
    onsubmit: e => {
      e.preventDefault();
      const v = input.value.trim();
      if (v) navigate(`/ord/${encodeURIComponent(v)}`);
    },
  }, input, h('button.btn', { type: 'submit' }, icon('search'), ` ${t('lexicon.lookup')}`));

  const lemmaLink = l => href(`/ord/${encodeURIComponent(l.headword_norm)}`);
  let body;
  if (!form && query.lista === 'vanligaste') {
    // De 1000 vanligaste orden med rang, ordklass, grundbetydelse på gränssnittsspråket och antal belägg.
    const rows = getCommonLemmas(1000);
    body = h('div',
      h('h2', t('lexicon.topTitle')),
      h('p', t('lexicon.topIntro')),
      h('div.table-wrap', h('table.occ-table.top-table',
        h('thead', h('tr', ['#', t('lexicon.word'), t('lexicon.pos'), t('lexicon.meaning'), t('lexicon.count')].map(c => h('th', c)))),
        h('tbody', rows.map((l, i) => {
          const lang = pickLang(Object.keys(l.translations));
          return h('tr',
            h('td.muted', i + 1),
            h('td', h('a.medieval', { href: lemmaLink(l) }, headword(l.headword_norm, l.homonym))),
            h('td', posName(l.pos)),
            h('td', l.translations[lang] ?? ''),
            h('td', l.n),
          );
        })),
      )),
    );
  } else if (!form) {
    const common = searchLemmas('', 80);
    body = h('div',
      h('p', t('lexicon.intro')),
      h('h2', t('lexicon.common')),
      h('div.lemma-cloud', common.map(l => h('a.chip', { href: lemmaLink(l) }, h('span.medieval', headword(l.headword_norm, l.homonym)), h('span.muted', ` ${l.n}`)))),
      h('p', h('a.btn', { href: href('/ord', { lista: 'vanligaste' }) }, t('lexicon.topLink'))),
    );
  } else {
    const found = lookupLemma(form);
    if (!found.length) {
      const near = searchLemmas(form.slice(0, 3), 30);
      body = h('div',
        h('p', rich(t('lexicon.notFound'), { w: h('strong.medieval', form) })),
        near.length && [h('p', t('lexicon.similar')), h('div.lemma-cloud', near.map(l => h('a.chip', { href: href(`/ord/${encodeURIComponent(l.headword_norm)}`) }, h('span.medieval', headword(l.headword_norm, l.homonym)))))],
        h('p', h('a', { href: href('/sok', { q: form }) }, t('lexicon.searchAll')), '.'),
      );
    } else {
      body = found.map(le =>
        h('article.lemma',
          h('h2', h('span.medieval', headword(le.headword_norm, le.homonym)), le.pos && h('span.subtitle', ` – ${posName(le.pos)}`), ' ', wordButton(le.headword_norm)),
          Object.keys(le.translations).length > 0 &&
            h('dl.lemma-tr', langs.filter(c => le.translations[c]).map(c => [h('dt', langName(c)), h('dd', le.translations[c])])),
          le.zoega_text && h('blockquote.zoega', h('div.muted', t('lexicon.zoega')), le.zoega_text.replace(/~/g, le.headword_norm)),
          le.cognate && h('p.lemma-cognate', h('span.muted', `${t('tip.cognate', { lang: langNameInline(cognateLang()) })} `), cognateView(le.cognate, cognateLang())),
          // Sammansatt ord: betydelsen, delarna och varje del för sig.
          compoundExplanation(le.headword_norm, le.translations, le.compound, le.compound.parts.get(le.id), { lang: uiLang(), cogLang: cognateLang() }),
          le.partOf?.length > 0 && h('p', h('span.muted', t('compound.partOf')),
            le.partOf.map((c, i) => [i ? ', ' : '', h('a.medieval', { href: href(`/ord/${encodeURIComponent(c.headword)}`) }, headword(c.headword, c.homonym))])),
          Object.keys(le.historic).length > 0 && [
            h('h3', t('tip.historic').replace(/:$/, '')),
            h('dl.lemma-tr', HIST.filter(c => le.historic[c]).map(c => [
              h('dt', langName(c)),
              h('dd', h('span.medieval', le.historic[c].form), ' ', h('span.muted', `(${le.historic[c].source === 'regel' ? t('tip.rule') : le.historic[c].source})`)),
            ])),
          ],
          inflectionSection(le),
          le.variants?.length > 0 && h('p', h('span.muted', t('lexicon.variants')), le.variants.map((x, i) => [i ? ', ' : '', h('span.medieval', x.variant), x.note && h('span.muted', ` (${x.note})`)])),
          le.forms.length > 1 && h('p', h('span.muted', t('lexicon.forms')), h('span.medieval', le.forms.filter(f => f !== le.headword_norm).join(', '))),
          h('p.muted', t('lexicon.occ', { n: le.occurrences.length })),
          h('div.table-wrap',
            h('table.occ-table',
              h('thead', h('tr', h('th', t('lexicon.stanza')), h('th', t('lexicon.line')), langs.map(c => h('th', langName(c))))),
              h('tbody',
                le.occurrences.map(o =>
                  h('tr',
                    h('td', h('a', { href: href(`/w/${o.work_id}/${o.number}`) }, readableWorks().length > 1 ? `${readableWorks().find(w => w.id === o.work_id)?.title ?? o.work_id} ${o.number}` : o.number)),
                    h('td.medieval', highlightWord(o.line, o.surface)),
                    langs.map(code => h('td', o[code] ?? '')),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }
  }

  mount(h('section.lexicon', h('header.page-head', h('h1', t('lexicon.title')), form_), body));
}

// Böjning: tabellen (belagda former i fetstil), vad de övriga formerna bygger på, och en exempelrad
// ur texterna för varje belagd form, med radens översättning.
function inflectionSection(le) {
  const p = getInflection(le.id);
  if (!p) return null;
  const examples = getInflectionExamples(le.id, uiLang());
  return [
    h('h3', t('lexicon.paradigm')),
    paradigmTable(p, { title: false }),
    p.basis === 'belagd' ? h('p.muted', t('lexicon.attestedOnly'))
      : p.basis !== 'mönster' && h('p.muted', t('lexicon.inflectionNote', { basis: t(`lexicon.basis.${p.basis}`) })),
    examples.length > 0 && [
      h('h3', t('lexicon.examples')),
      h('ul.inflection-examples', examples.map(x =>
        h('li',
          h('strong.medieval', x.norm), ' ', h('span.muted', describeMorph(x.morph).join(', ')), ' · ',
          h('a', { href: href(`/w/${x.work_id}/${x.number}`) }, stanzaRef(x.work_id, x.number)),
          h('div.ex-line.medieval', highlightWord(x.line, x.surface)),
          x.translation && h('div.ex-tr', x.translation),
        ))),
    ],
  ];
}

function highlightWord(line, surface) {
  const i = line.indexOf(surface);
  return i < 0 ? line : [line.slice(0, i), h('mark', surface), line.slice(i + surface.length)];
}
