// Startsida: alla verk, grupperade per samling.
import { getWorks, getWork, getStanza } from '../db.js';
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import { t, uiLang, pickLang } from '../i18n.js';
import { STUDY_LANGS } from '../state.js';
import { setTitle, setActiveNav, dailyStanzaRef, readableWorks } from './common.js';

export function libraryView() {
  setTitle();
  setActiveNav('read');
  const works = getWorks(uiLang());
  const collections = works.filter(w => !w.parent_id);
  const childrenOf = id => works.filter(w => w.parent_id === id);

  mount(
    h('section.library',
      h('header.page-head',
        h('h1', t('nav.read')),
        h('p.lede', t('library.lede')),
      ),
      dailyStanza(),
      collections.map(c =>
        h('section.collection',
          h('h2', c.title),
          c.subtitle && h('p.muted', c.subtitle),
          c.description && h('p', c.description),
          h('div.work-grid',
            (childrenOf(c.id).length ? childrenOf(c.id) : [c]).map(w =>
              h('a.work-card', { href: href(`/w/${w.id}`) },
                h('span.work-title', w.title),
                w.subtitle && h('span.work-subtitle', w.subtitle),
                w.description && h('span.work-desc', w.description),
                w.stanza_count && h('span.badge', t('common.stanzas', { n: w.stanza_count })),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

// Dagens strof: samma för alla under ett dygn, med bokstavlig översättning
// (isländska: modern isländsk text).
function dailyStanza() {
  const ref = dailyStanzaRef();
  const s = ref && getStanza(ref.work, ref.n, uiLang());
  if (!s) return null;
  const n = ref.n;
  const text = (lang, layer) => s.texts.find(x => x.lang === lang && x.layer === layer)?.text ?? '';
  const norm = text('non', 'norm');
  const lit = uiLang() === 'is' ? text('is', 'modern') : text(pickLang(STUDY_LANGS), 'literal');
  return h('a.daily', { href: href(`/w/${ref.work}/${n}`) },
    h('span.daily-label', t('library.daily', { n }), readableWorks().length > 1 && ` · ${getWork(ref.work, uiLang())?.title ?? ''}`),
    h('span.daily-text.medieval', norm),
    lit && h('span.daily-lit', lit),
  );
}
