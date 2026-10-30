// Källor och licenser – krävs bl.a. för CC BY-SA-attribuering.
import { getSources } from '../db.js';
import { h, mount } from '../dom.js';
import { t, sourceText } from '../i18n.js';
import { setTitle, setActiveNav } from './common.js';

export function sourcesView() {
  setTitle(t('nav.sources'));
  setActiveNav('sources');
  mount(
    h('section.sources',
      h('header.page-head',
        h('h1', t('sources.title')),
        h('p.lede', t('sources.lede')),
      ),
      h('div.table-wrap',
        h('table.source-table',
          h('thead', h('tr', h('th', t('sources.work')), h('th', t('sources.author')), h('th', t('sources.year')), h('th', t('sources.license')))),
          h('tbody',
            getSources().map(s =>
              h('tr',
                h('td', s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener' }, sourceText(s.id, 'title', s.title)) : sourceText(s.id, 'title', s.title)),
                h('td', sourceText(s.id, 'author', s.author) ?? ''),
                h('td', s.year ?? ''),
                h('td', sourceText(s.id, 'license', s.license) ?? ''),
              ),
            ),
          ),
        ),
      ),
      h('h2', t('sources.licenseTitle')),
      h('p', t('sources.licenseText')),
      h('h2', t('sources.software')),
      h('p', t('sources.softwareText')),
    ),
  );
}
