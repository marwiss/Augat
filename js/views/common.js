// Delade bitar för vyerna: sidtitel, navigering i sidhuvudet, val av verk.
import { getWorks } from '../db.js';
import { h } from '../dom.js';
import { t, uiLang } from '../i18n.js';
import { save, settings } from '../state.js';
import { APP } from '../app-info.js';
import { href, navigate } from '../router.js';

export function setTitle(...parts) {
  document.title = [...parts.filter(Boolean), APP.name].join(' · ');
}

// Markerar aktiv länk i toppmenyn (och rullar fram den när menyn rullas i sidled på smala skärmar).
export function setActiveNav(key) {
  for (const a of document.querySelectorAll('.top-nav a')) {
    a.classList.toggle('active', a.dataset.nav === key);
    if (a.dataset.nav === key) a.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
}

// Verk med strofer (inte samlingar), i samlingens ordning.
export const readableWorks = () => getWorks(uiLang()).filter(w => w.stanza_count);

// "Strof N", eller "Völuspá N" när appen har flera verk (i listor över förekomster).
export const stanzaRef = (work, n) =>
  readableWorks().length > 1 ? `${readableWorks().find(w => w.id === work)?.title ?? work} ${n}` : t('common.stanza', { n });

// Verket i adressens ?verk=, annars det senast valda, annars det första.
export function workParam(query = {}) {
  const works = readableWorks();
  const id = (works.find(w => w.id === query.verk) ?? works.find(w => w.id === settings.lastWork) ?? works[0])?.id ?? null;
  if (id && id !== settings.lastWork) save({ lastWork: id });
  return id;
}

// Länk och navigering till samma vy med vissa parametrar ändrade:
//   const { link, go } = routeWith('/granska', { verk, sprak });  link({ n: 3 }) → '#/granska?…&n=3'
export function routeWith(path, params) {
  return { link: q => href(path, { ...params, ...q }), go: q => navigate(path, { ...params, ...q }) };
}

// Rullista för att byta verk (visas bara när det finns flera).
export function workPicker(current, onchange) {
  const works = readableWorks();
  if (works.length < 2) return null;
  return h('label', h('span', t('search.work')),
    h('select', { onchange: e => onchange(e.target.value) },
      works.map(w => h('option', { value: w.id, selected: w.id === current }, w.title))));
}

// Dagens strof: samma för alla under ett dygn, vald bland alla verkens strofer.
export function dailyStanzaRef() {
  const works = readableWorks();
  const total = works.reduce((a, w) => a + w.stanza_count, 0);
  if (!total) return null;
  let i = (Math.floor(Date.now() / 86400000) * 37) % total;
  for (const w of works) {
    if (i < w.stanza_count) return { work: w.id, n: i + 1 };
    i -= w.stanza_count;
  }
  return null;
}
