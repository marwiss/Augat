// Teman: översikt över alla teman och strofer per tema.
import { getThemes, getTheme } from '../db.js';
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import { t, uiLang, pickLang } from '../i18n.js';
import { STUDY_LANGS } from '../state.js';
import { setTitle, setActiveNav, stanzaRef } from './common.js';
import { notFound } from './not-found.js';

export function themesView() {
  setTitle(t('themes.title'));
  setActiveNav('themes');
  const themes = getThemes(uiLang());
  const max = Math.max(...themes.map(th => th.n));
  mount(
    h('section.themes',
      h('header.page-head',
        h('h1', t('themes.title')),
        h('p.lede', t('themes.lede')),
      ),
      h('div.theme-cloud',
        themes.map(th =>
          h('a.theme-chip', { href: href(`/tema/${th.id}`), style: `--w:${(0.85 + (0.6 * th.n) / max).toFixed(2)}` },
            th.name, h('span.count', th.n)),
        ),
      ),
    ),
  );
}

export function themeView({ id }) {
  const th = getTheme(id, uiLang(), uiLang() === 'is' ? 'is' : pickLang(STUDY_LANGS), uiLang() === 'is' ? 'modern' : 'literal');
  if (!th) return notFound(t('notFound.theme'));
  setTitle(th.name, t('themes.title'));
  setActiveNav('themes');
  const other = th.names.filter(n => n.lang !== th.text_lang).map(n => n.name).join(' · ');
  mount(
    h('section.theme',
      h('header.page-head',
        h('p.crumbs', h('a', { href: href('/tema') }, t('themes.title'))),
        h('h1', th.name),
        h('p.muted', other),
        th.synonyms && h('p.muted', t('theme.searchWords'), th.synonyms.replace(/,/g, ', ')),
        h('p', t('theme.count', { n: th.stanzas.length })),
      ),
      h('div.theme-list',
        th.stanzas.map(s =>
          h('a.result', { href: href(`/w/${s.work_id}/${s.number}`) },
            h('span.result-head', stanzaRef(s.work_id, s.number)),
            h('span.result-text.medieval', (s.original ?? '').split('\n').slice(0, 2).join(' / ')),
            s.literal && h('span.muted', s.literal),
          ),
        ),
      ),
    ),
  );
}
