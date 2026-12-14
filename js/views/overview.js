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
    h('a.stanza-card', { href: href(`/w/${workId}/${s.number}`), dataset: { themes: s.themes.join(' '), number: s.number } },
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

// Temafilter: markerar strofer med valt tema och tonar ned övriga. Under knapparna visas
// strofernas nummer som länkar, eftersom de markerade stroferna ofta ligger långt ned på sidan.
// En kort stund efter valet flyttas fokus till den första markerade strofen, om läsaren inte
// själv har börjat scrolla under tiden.
const AUTO_SCROLL_MS = 900;

function themeFilter(workId) {
  const themes = getThemes(uiLang(), workId).filter(th => th.n > 0);
  let active = null;
  let pending = 0;
  const cancel = () => {
    clearTimeout(pending);
    pending = 0;
    for (const ev of ['wheel', 'touchmove', 'keydown']) removeEventListener(ev, cancel);
  };
  let matches = [];
  const result = h('p.theme-result', { 'aria-live': 'polite' });
  // Fast ruta nere till höger: bläddra mellan de markerade stroferna var man än är på sidan.
  const pos = h('span.theme-nav-pos');
  let cur = -1; // senast visade träff
  const step = dir => () => {
    cancel();
    // Utgå från skärmens mitt, så att bläddringen fungerar även efter egen scrollning. Hamnar valet
    // på den senast visade strofen (som inte kan centreras längst ned på sidan, eller som sidan
    // ännu rullar mot) tas nästa i ordningen.
    const mid = innerHeight / 2;
    const offs = matches.map(c => { const r = c.getBoundingClientRect(); return r.top + r.height / 2 - mid; });
    let i = dir > 0 ? offs.findIndex(y => y > 8) : offs.findLastIndex(y => y < -8);
    if (i === cur || i < 0) i = cur < 0 ? (dir > 0 ? 0 : matches.length - 1) : cur + dir;
    go((i + matches.length) % matches.length, false);
  };
  // focus = false när man bläddrar med knapparna, så att fokus stannar på knappen.
  const go = (i, focus = true) => {
    cur = i;
    showCard(matches[i], focus);
    pos.textContent = `${t('common.stanza', { n: matches[i].dataset.number })} · ${i + 1}/${matches.length}`;
  };
  const nav = h('div.theme-nav', { hidden: true },
    h('button.icon-btn', { type: 'button', 'aria-label': t('overview.prevMatch'), title: t('overview.prevMatch'), onclick: step(-1) }, '‹'),
    pos,
    h('button.icon-btn', { type: 'button', 'aria-label': t('overview.nextMatch'), title: t('overview.nextMatch'), onclick: step(1) }, '›'),
    h('button.icon-btn', { type: 'button', 'aria-label': t('overview.clearTheme'), title: t('overview.clearTheme'),
      onclick: () => bar.querySelector('button.active')?.click() }, '×'),
  );
  const bar = h('div.theme-filter',
    h('span.muted', t('overview.markTheme')),
    themes.map(th =>
      h('button.theme-chip', { type: 'button', 'aria-pressed': 'false', dataset: { id: th.id }, onclick: () => {
        cancel();
        active = active === th.id ? null : th.id;
        for (const b of bar.querySelectorAll('button')) {
          b.classList.toggle('active', b.dataset.id === active);
          b.setAttribute('aria-pressed', String(b.dataset.id === active));
        }
        const root = bar.closest('.overview');
        root.classList.toggle('filtering', !!active);
        matches = [];
        cur = -1;
        for (const c of root.querySelectorAll('.stanza-card')) {
          const hit = !!active && c.dataset.themes.split(' ').includes(active);
          c.classList.toggle('match', hit);
          if (hit) matches.push(c);
        }
        // Avsnitt utan träffar tonas också ned, så att det syns var i dikten temat förekommer.
        for (const sec of root.querySelectorAll('.group, .subgroup'))
          sec.classList.toggle('has-match', !!sec.querySelector('.stanza-card.match'));
        result.replaceChildren(...(active ? [
          h('span.muted', t('overview.themeHits', { n: matches.length })),
          ...matches.map((c, i) => h('a', { href: c.getAttribute('href'), onclick: e => { e.preventDefault(); go(i); } }, c.dataset.number)),
        ] : []));
        nav.hidden = !matches.length;
        pos.textContent = t('overview.themeHits', { n: matches.length }).replace(/:\s*$/, '');
        if (matches.length) {
          pending = setTimeout(() => { cancel(); go(0); }, AUTO_SCROLL_MS);
          for (const ev of ['wheel', 'touchmove', 'keydown']) addEventListener(ev, cancel, { passive: true });
        }
      } }, th.name, h('span.count', th.n)),
    ),
  );
  return h('div', bar, result, nav);
}

// Scrolla till en markerad strof på sidan, ge den fokus (Enter öppnar den sedan) och låt den
// pulsera kort så att ögat hittar den.
function showCard(card, focus = true) {
  if (!card.isConnected) return; // läsaren har hunnit byta sida
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  card.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  if (focus) card.focus({ preventScroll: true });
  card.classList.remove('arrive');
  void card.offsetWidth; // starta om animationen om samma kort visas igen
  card.classList.add('arrive');
  card.addEventListener('animationend', () => card.classList.remove('arrive'), { once: true });
}

// Ankarlänkar inom en hash-routad sida: scrolla i stället för att byta route.
const jump = id => e => {
  e.preventDefault();
  document.getElementById(`g-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
