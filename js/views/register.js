// Register över personer, gudar, väsen, platser, föremål och begrepp i texten.
import { getEntities, getEntity } from '../db.js';
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import { t, uiLang } from '../i18n.js';
import { setTitle, setActiveNav, stanzaRef } from './common.js';
import { notFound } from './not-found.js';
import { headword } from '../grammar.js';

const KINDS = ['gud', 'person', 'jätte', 'dvärg', 'väsen', 'plats', 'föremål', 'begrepp'];

export function registerView() {
  setTitle(t('register.title'));
  setActiveNav('register');
  const all = getEntities(uiLang());
  mount(
    h('section.register',
      h('header.page-head',
        h('h1', t('register.title')),
        h('p.lede', t('register.lede')),
      ),
      KINDS.filter(k => all.some(e => e.kind === k)).map(k =>
        h('section.group',
          h('h2', t(`kind.${k}`)),
          h('div.theme-list',
            all.filter(e => e.kind === k).map(e =>
              h('a.result', { href: href(`/register/${e.id}`) },
                h('span.result-head', e.name),
                h('span.result-text', (e.description ?? '').split(/(?<=\.) /)[0]),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

export function entityView({ id }) {
  const e = getEntity(id, uiLang());
  if (!e) return notFound(t('notFound.entity'));
  setTitle(e.name, t('register.title'));
  setActiveNav('register');
  const stanzas = [...new Map(e.occurrences.map(o => [`${o.work_id}/${o.number}`, o])).values()];
  mount(
    h('section.register',
      h('header.page-head',
        h('p.crumbs', h('a', { href: href('/register') }, t('register.title'))),
        h('h1', e.name),
        h('p.lede', e.description),
        e.forms.length > 0 && h('p', h('span.muted', t('register.lemmas')), e.forms.map((f, i) => [i ? ', ' : '', h('a.medieval', { href: href(`/ord/${encodeURIComponent(f.headword_norm)}`) }, headword(f.headword_norm, f.homonym))])),
      ),
      h('h2', t('register.occ', { n: e.occurrences.length, s: stanzas.length })),
      h('div.theme-list',
        e.occurrences.map(o => {
          const i = o.line.indexOf(o.surface);
          return h('a.result', { href: href(`/w/${o.work_id}/${o.number}`) },
            h('span.result-head', stanzaRef(o.work_id, o.number)),
            h('span.result-text.medieval', i < 0 ? o.line : [o.line.slice(0, i), h('mark', o.surface), o.line.slice(i + o.surface.length)]),
          );
        }),
      ),
    ),
  );
}
