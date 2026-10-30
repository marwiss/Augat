// Översikt över ett verk: grupper av sammanhängande strofer med beskrivningar.
import { getWork, getGroups, getStanzaList, getThemes } from '../db.js';
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import { t, uiLang, pickLang } from '../i18n.js';
import { STUDY_LANGS } from '../state.js';
import { setTitle, setActiveNav } from './common.js';
import { notFound } from './not-found.js';

export function overviewView({ work: workId }) {
  const lang = uiLang();
  const work = getWork(workId, lang);
  if (!work) return notFound();
  setTitle(work.title);
  setActiveNav('read');

  const groups = getGroups(workId, lang);
  // Översättningsrad under första raden: isländska läsare får modern isländsk text.
  const stanzas = getStanzaList(workId, lang === 'is' ? 'is' : pickLang(STUDY_LANGS), lang === 'is' ? 'modern' : 'literal');
  const card = s =>
    h('a.stanza-card', { href: href(`/w/${workId}/${s.number}`), dataset: { themes: s.themes.join(' ') } },
      h('span.num', s.number),
      h('span.first.medieval', s.original),
      s.translation && h('span.trans', s.translation),
    );
  const inRange = g => stanzas.filter(s => s.number >= g.first_stanza && s.number <= g.last_stanza);
  const range = g => (g.first_stanza === g.last_stanza ? t('common.range1', { a: g.first_stanza }) : t('common.range', { a: g.first_stanza, b: g.last_stanza }));

  mount(
    h('section.overview',
      h('header.page-head',
        h('p.crumbs', h('a', { href: href('/') }, t('nav.read'))),
        h('h1', work.title, work.subtitle && h('span.subtitle', ` – ${work.subtitle}`)),
        work.description && h('p.lede', work.description),
        themeFilter(workId),
        h('nav.toc', { 'aria-label': t('overview.toc') },
          groups.map(g => h('a', { href: `#g-${g.id}`, onclick: jump(g.id) }, g.title, h('span.muted', ` ${range(g)}`))),
        ),
      ),
      groups.map(g =>
        h('section.group', { id: `g-${g.id}` },
          h('h2', g.title, h('span.range', range(g))),
          g.description && h('p.group-desc', g.description),
          g.children.length
            ? g.children.map(c =>
                h('section.subgroup',
                  h('h3', c.title, h('span.range', range(c))),
                  c.description && h('p.group-desc', c.description),
                  h('div.stanza-grid', inRange(c).map(card)),
                ),
              )
            : h('div.stanza-grid', inRange(g).map(card)),
        ),
      ),
    ),
  );
}

// Temafilter: markerar strofer med valt tema och tonar ned övriga.
function themeFilter(workId) {
  const themes = getThemes(uiLang(), workId).filter(th => th.n > 0);
  let active = null;
  const bar = h('div.theme-filter',
    h('span.muted', t('overview.markTheme')),
    themes.map(th =>
      h('button.theme-chip', { type: 'button', 'aria-pressed': 'false', dataset: { id: th.id }, onclick: () => {
        active = active === th.id ? null : th.id;
        for (const b of bar.querySelectorAll('button')) {
          b.classList.toggle('active', b.dataset.id === active);
          b.setAttribute('aria-pressed', String(b.dataset.id === active));
        }
        const root = bar.closest('.overview');
        root.classList.toggle('filtering', !!active);
        for (const c of root.querySelectorAll('.stanza-card'))
          c.classList.toggle('match', !!active && c.dataset.themes.split(' ').includes(active));
      } }, th.name, h('span.count', th.n)),
    ),
  );
  return bar;
}

// Ankarlänkar inom en hash-routad sida: scrolla i stället för att byta route.
const jump = id => e => {
  e.preventDefault();
  document.getElementById(`g-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
