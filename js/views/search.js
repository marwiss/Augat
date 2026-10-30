// Fritextsökning i alla lager (diakritikvikt: "thorf" hittar "þǫrf").
import { searchText, getLayerCatalog, getWorks, getLanguages, searchThemes } from '../db.js';
import { h, mount, icon, rich } from '../dom.js';
import { href, navigate } from '../router.js';
import { fold } from '../fold.js';
import { t, uiLang, langName, layerLabel } from '../i18n.js';
import { setTitle, setActiveNav } from './common.js';

export function searchView(_, query) {
  const q = query.q ?? '';
  const workId = query.w ?? '';
  const lang = query.l ?? '';
  setTitle(q ? t('search.titleQ', { q }) : t('search.title'));
  setActiveNav('search');

  const works = getWorks(uiLang()).filter(w => w.stanza_count);
  const labels = Object.fromEntries(getLayerCatalog().map(l => [`${l.lang}:${l.layer}`, l]));
  const input = h('input.search-input', { type: 'search', name: 'q', value: q, placeholder: t('search.placeholder'), 'aria-label': t('search.term'), autofocus: true });
  const scope = h('select', { name: 'w', 'aria-label': t('search.work') },
    h('option', { value: '' }, t('search.allWorks')),
    works.map(w => h('option', { value: w.id, selected: w.id === workId }, w.title)),
  );
  // Diakritikvikningen gör att t.ex. "häst" även träffar engelska "hast" – språkfiltret hjälper.
  const langSel = h('select', { name: 'l', 'aria-label': t('search.lang') },
    h('option', { value: '' }, t('search.allLangs')),
    getLanguages().map(l => h('option', { value: l.code, selected: l.code === lang }, langName(l.code, l.name_sv))),
  );
  const form = h('form.search-form', {
    role: 'search',
    onsubmit: e => {
      e.preventDefault();
      navigate('/sok', { q: input.value.trim(), w: scope.value, l: langSel.value });
    },
  }, input, scope, langSel, h('button.btn', { type: 'submit' }, icon('search'), ` ${t('search.submit')}`));

  let body;
  if (!q) {
    body = h('div.search-help',
      h('p', t('search.help')),
      h('ul',
        h('li', rich(t('search.helpDiacritics'))),
        h('li', rich(t('search.helpPrefix'))),
        h('li', t('search.helpAll')),
      ),
      h('p', rich(t('search.helpThemes'))),
    );
  } else {
    const { terms, results } = searchText(q, { workId: workId || null, lang: lang || null });
    const byStanza = new Map();
    for (const r of results) {
      const k = `${r.work_id}/${r.number}`;
      if (!byStanza.has(k)) byStanza.set(k, { ...r, hits: [] });
      byStanza.get(k).hits.push(r);
    }
    const themes = searchThemes(q, uiLang());
    body = h('div.results',
      themes.length > 0 && h('div.theme-hits', h('span.muted', t('search.themes')), themes.map(th => h('a.theme-chip', { href: href(`/tema/${th.id}`) }, th.name, h('span.count', th.n)))),
      h('p.muted', { role: 'status' }, results.length ? t('search.count', { s: byStanza.size, r: results.length }) : t('search.none')),
      [...byStanza.values()].map(s =>
        h('a.result', { href: href(`/w/${s.work_id}/${s.number}`) },
          h('span.result-head', `${works.find(w => w.id === s.work_id)?.title ?? s.work_id} ${s.number}`),
          s.hits.slice(0, 4).map(hit =>
            h('span.result-hit',
              h('span.result-layer', labels[`${hit.lang}:${hit.layer}`] ? layerLabel(labels[`${hit.lang}:${hit.layer}`]) : `${hit.lang}/${hit.layer}`),
              h('span.result-text', highlight(excerpt(hit.text, terms), terms)),
            ),
          ),
          s.hits.length > 4 && h('span.muted', t('search.more', { n: s.hits.length - 4 })),
        ),
      ),
    );
  }

  mount(h('section.search', h('header.page-head', h('h1', t('search.title')), form), body));
}

// Raderna som innehåller träffar (högst tre), annars början.
function excerpt(text, terms) {
  const lines = text.split('\n');
  const hit = lines.filter(l => fold(l).split(' ').some(w => terms.some(x => w.startsWith(x))));
  return (hit.length ? hit : lines).slice(0, 3).join(' / ');
}

// Markerar ord vars vikta form börjar med något sökord.
function highlight(text, terms) {
  return text.split(/(\s+|[.,;:!?»«"“”()])/).map(part => {
    const f = fold(part);
    return f && terms.some(x => f.startsWith(x)) ? h('mark', part) : part;
  });
}
