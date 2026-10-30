// Sidan som visas för okända adresser, strofer eller verk.
import { h, mount } from '../dom.js';
import { href } from '../router.js';
import { t } from '../i18n.js';
import { setTitle } from './common.js';

export function notFound(message = t('notFound.page')) {
  setTitle(t('notFound.title'));
  mount(h('section.page-head', h('h1', t('notFound.title')), h('p', message), h('p', h('a', { href: href('/') }, t('notFound.back')))));
}
