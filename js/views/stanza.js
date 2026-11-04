// En strof i valfria parallella lager.
import { getWork, getStanza, getLayerCatalog } from '../db.js';
import { h, mount, icon, rich } from '../dom.js';
import { href, navigate } from '../router.js';
import { settings, save } from '../state.js';
import { toRunes, toShortTwig, toElderFuthark } from '../runes.js';
import { layerPicker } from '../components/layer-picker.js';
import { manuscriptViewer } from '../components/manuscript-viewer.js';
import { ttsButton, stopSpeaking, audioFileButton } from '../components/speech.js';
import { toIpa } from '../ipa.js';
import { meterOf, scanAlliteration } from '../meter.js';
import { isBookmarked, toggleBookmark, getNote, setNote } from '../personal.js';
import { showTooltip, hideTooltip } from '../components/word-tooltip.js';
import { matchToken } from '../match.js';
import { posName, headword } from '../grammar.js';
import { t, uiLang, layerLabel, langName, sourceText } from '../i18n.js';
import { STUDY_LANGS } from '../state.js';
import { setTitle, setActiveNav } from './common.js';
import { notFound } from './not-found.js';
import { compoundList } from '../components/cognate.js';

const status = code => t(`status.${code}`);

let keyHandler = null;
let pickerOpen = false;

export function stanzaView({ work: workId, n }, query = {}) {
  const number = Number(n);
  const work = getWork(workId, uiLang());
  const stanza = work && getStanza(workId, number, uiLang());
  if (!stanza) return notFound(t('notFound.stanza', { n }));
  if (settings.lastWork !== workId) save({ lastWork: workId }); // lärverktygen öppnar det verk man senast läste
  stopSpeaking();
  setTitle(t('common.stanza', { n: number }), work.title);
  setActiveNav('read');

  const catalog = getLayerCatalog(workId);
  // Delbara länkar: #/w/havamal/77?lager=non:norm,sv:classic
  if (query.lager) {
    const wanted = query.lager.split(',');
    save({ layers: catalog.map(l => `${l.lang}:${l.layer}`).filter(k => wanted.includes(k)) });
  }
  const layersEl = h('div.layers');
  wordHover(layersEl, stanza, workId);
  const render = () => layersEl.replaceChildren(...renderLayers(stanza, catalog));
  render();

  const prev = number > 1 ? href(`/w/${workId}/${number - 1}`) : null;
  const next = number < stanza.count ? href(`/w/${workId}/${number + 1}`) : null;
  const picker = h('div.picker-wrap', { hidden: !pickerOpen }, layerPicker(catalog, render));
  const toggle = h('button.btn', {
    type: 'button',
    'aria-expanded': String(pickerOpen),
    onclick: () => {
      pickerOpen = !pickerOpen;
      picker.hidden = !pickerOpen;
      toggle.setAttribute('aria-expanded', String(pickerOpen));
    },
  }, icon('layers'), ` ${t('stanza.chooseLayers')}`);

  const noteBox = h('div.note-box', { hidden: !getNote(workId, number) },
    h('label', h('span.muted', t('stanza.noteLabel')),
      h('textarea', { rows: 3, oninput: e => setNote(workId, number, e.target.value) }, getNote(workId, number))));

  const jump = h('input.jump', {
    type: 'number', min: 1, max: stanza.count, value: number, 'aria-label': t('stanza.goto'),
    onchange: e => {
      const v = Math.min(stanza.count, Math.max(1, Number(e.target.value) || 1));
      navigate(`/w/${workId}/${v}`);
    },
  });

  const article = h('article.stanza-view',
      h('header.stanza-head',
        h('p.crumbs',
          h('a', { href: href('/') }, t('nav.read')), ' › ',
          h('a', { href: href(`/w/${workId}`) }, work.title),
          stanza.group && [' › ', h('a', { href: href(`/w/${workId}`) }, stanza.group.title)],
        ),
        h('div.stanza-nav',
          h('a.icon-btn', { href: prev, 'aria-disabled': String(!prev), 'aria-label': t('stanza.prev'), title: t('stanza.prevKey') }, icon('left')),
          h('h1', `${t('stanza.heading')} `, jump, h('span.muted', t('stanza.of', { n: stanza.count }))),
          h('a.icon-btn', { href: next, 'aria-disabled': String(!next), 'aria-label': t('stanza.next'), title: t('stanza.nextKey') }, icon('right')),
          h('span.spacer'),
          bookmarkButton(workId, number),
          noteButton(workId, number, () => noteBox),
          toggle,
        ),
        stanza.speaker && h('p.stanza-speaker', h('a', { href: href(`/register/${stanza.speaker.id}`) }, t('stanza.speaker', { name: stanza.speaker.name }))),
        stanza.themeList.length > 0 && h('div.stanza-themes', stanza.themeList.map(th => h('a.theme-chip', { href: href(`/tema/${th.id}`) }, th.name))),
        picker,
        noteBox,
      ),
      layersEl,
    );
  mount(article);

  // Pekskärm: svep åt vänster för nästa strof och åt höger för föregående. Svep i manuskriptbilden
  // (panorering), i formulär och i tabeller som rullas i sidled räknas inte, och inte heller när text markeras.
  let touch = null;
  article.addEventListener('touchstart', e => {
    if (!e.target.closest('.w, .il-word')) hideTooltip(0); // tryck utanför orden stänger tooltipen
    const p = e.touches[0];
    touch = e.touches.length === 1 && !e.target.closest('.ms-stage, input, textarea, select, .table-wrap') ? { x: p.clientX, y: p.clientY } : null;
  }, { passive: true });
  article.addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) / 2 || String(getSelection()).trim()) return;
    const target = dx < 0 ? next : prev;
    if (target) location.hash = target;
  }, { passive: true });

  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = e => {
    if (!location.hash.startsWith(`#/w/${workId}/`)) return document.removeEventListener('keydown', keyHandler);
    if (e.target.closest('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' && prev) location.hash = prev;
    if (e.key === 'ArrowRight' && next) location.hash = next;
  };
  document.addEventListener('keydown', keyHandler);
}

function renderLayers(stanza, catalog) {
  const chosen = catalog.filter(l => settings.layers.includes(`${l.lang}:${l.layer}`));
  if (!chosen.length) return [h('p.empty', t('stanza.noLayers'))];
  const out = [];
  for (const l of chosen) {
    // Ett lager kan ha flera källor och ge flera kort.
    const cards = [layerCard(stanza, l)].flat().filter(Boolean);
    out.push(...cards);
  }
  return out;
}

function layerCard(stanza, l) {
  // Upphovet i rubriken gäller den här strofens text, t.ex. glosfilen där utgåvan saknar strofen.
  const own = stanza.texts.filter(x => x.lang === l.lang && x.layer === l.layer);
  if (own.length) l = { ...l, credit: [...new Set(own.map(x => x.source_short).filter(Boolean))].join(', ') || null };
  // Bilden kommer från den handskrift där strofen står, t.ex. en senare avskrift när Codex Regius saknar den.
  if (l.layer === 'image' && stanza.manuscript_name) l = { ...l, credit: stanza.manuscript_name };
  const head = (...extra) =>
    h('header.layer-head',
      h('h2', layerLabel(l)),
      ...extra,
    );

  if (l.layer === 'image') {
    if (!stanza.image_path) return missing(l, head);
    const region = name => stanza.regions.find(r => r.folio === name);
    const pages = [{ name: stanza.folio_name, src: stanza.image_path, region: region(stanza.folio_name) }];
    if (stanza.image_end_path) pages.push({ name: stanza.folio_end_name, src: stanza.image_end_path, region: region(stanza.folio_end_name) });
    return h('section.layer.layer-image',
      head(h('span.badge', t('stanza.folio', { shelf: stanza.shelfmark, folio: `${stanza.folio_name}${stanza.folio_end_name ? `–${stanza.folio_end_name}` : ''}` }))),
      manuscriptViewer(pages),
      h('footer.layer-source',
        t('stanza.imageNote'), h('a', { href: stanza.image_source_url, target: '_blank', rel: 'noopener' }, sourceText(stanza.image_source_id, 'title', stanza.image_source)),
        ` · ${sourceText(stanza.image_source_id, 'license', stanza.image_license)}`,
      ),
    );
  }

  // Runor för runsvenska (kortkvistrunor) och urnordiska (äldre futhark) ur respektive rekonstruktion.
  if (l.layer === 'runes' && l.lang !== 'non') {
    const src = stanza.texts.find(x => x.lang === l.lang && x.layer === 'old');
    if (!src) return missing(l, head);
    const fn = l.lang === 'urn-old' ? toElderFuthark : toShortTwig;
    return h('section.layer',
      head(h('span.badge.badge-recon', t('stanza.runesBadge'))),
      h('div.text.runic', { lang: 'non-Runr' }, src.text.split('\n').flatMap((line, i) => [i > 0 && '\n', fn(line)])),
      h('footer.layer-source', t(`stanza.runesNote.${l.lang}`)),
    );
  }

  if (l.layer === 'runes') {
    const norm = stanza.texts.find(x => x.lang === 'non' && x.layer === 'norm');
    if (!norm) return missing(l, head);
    return h('section.layer',
      head(h('span.badge.badge-recon', t('stanza.runesBadge'))),
      h('div.text.runic', { lang: 'non-Runr' }, runicWords(norm.text)),
      h('footer.layer-source', t('stanza.runesNote', { src: [norm.source_author, norm.source_year].filter(Boolean).join(' ') })),
    );
  }

  if (l.layer === 'wfw') return wordForWord(stanza, l, head);
  if (l.layer === 'etym') return withCompounds(wordForWord(stanza, l, head, `${l.lang}-ety`), stanza, l.lang);
  if (l.layer === 'lines') return withCompounds(lineByLine(stanza, l, head), stanza, l.lang);

  if (l.layer === 'meter') {
    if (!stanza.lines.length) return missing(l, head);
    const meter = meterOf(getWork(stanza.work_id, uiLang())?.meter, stanza.number);
    const { units, marks } = scanAlliteration(stanza.lines, meter);
    const unitOf = li => units.findIndex(u => u.includes(li));
    return h('section.layer.layer-meter',
      head(h('span.badge', meter)),
      h('div.meter',
        stanza.lines.map((li, i) =>
          h(`div.meter-line${i > 0 && unitOf(i) !== unitOf(i - 1) ? '.unit-start' : ''}`,
            h('span.meter-kind', units[unitOf(i)].length === 1 ? t('stanza.fullLine') : t('stanza.halfLine')),
            h('span.medieval', li.tokens.map((tok, ti) => {
              const m = marks[i][ti];
              return [ti ? ' ' : '', m ? h('b.stave', { title: t('stanza.stave', { s: m === 'V' ? t('stanza.vowel') : m }) }, tok.surface) : tok.surface];
            })),
          ),
        ),
      ),
      h('footer.layer-source', t(`meter.${meter}`), ' ', t('stanza.meterNote')),
    );
  }

  if (l.layer === 'ipa') {
    const src = stanza.lines.length ? stanza.lines.map(li => li.norm).join('\n') : stanza.texts.find(x => x.lang === 'non' && x.layer === 'norm')?.text;
    if (!src) return missing(l, head);
    return h('section.layer.layer-ipa',
      head(h('span.badge.badge-recon', status('rekonstruktion')), speechFor(stanza, l, { text: src })),
      h('div.text.ipa', toIpa(src)),
      h('footer.layer-source', t('stanza.ipaNote')),
    );
  }

  const texts = stanza.texts.filter(x => x.lang === l.lang && x.layer === l.layer);
  if (!texts.length) return missing(l, head);

  return texts.map(x =>
    h(`section.layer.layer-${l.layer}`,
      head(
        h(`span.badge.badge-${x.status}`, status(x.status)),
        speechFor(stanza, l, x),
      ),
      h(`div.text.${l.font}`, { lang: l.lang.replace('-old', ''), dataset: { lang: l.lang } }, wrapWords(x.text)),
      h('footer.layer-source',
        x.source_url
          ? h('a', { href: x.source_url, target: '_blank', rel: 'noopener' }, sourceName(x))
          : sourceName(x),
        license(x),
      ),
    ),
  );
}

// De etymologiska lagren förklarar också strofens sammansatta ord del för del (före lagrets källrad).
function withCompounds(section, stanza, lang) {
  const list = section instanceof Element && compoundList(stanza.lines.flatMap(li => li.tokens), stanza.compounds, lang);
  if (list) section.insertBefore(list, section.querySelector('footer.layer-source'));
  return section;
}

// Ord för ord: varje fornisländskt ord med glosan under, rad för rad i originalets ordföljd.
function wordForWord(stanza, l, head, glossKey = l.lang) {
  if (!stanza.lines.length || !stanza.lines[0].tokens[0]?.gloss[glossKey]) return missing(l, head);
  const src = stanza.texts.find(x => x.layer === l.layer && x.lang === l.lang);
  return h('section.layer.layer-wfw',
    head(
      src && h(`span.badge.badge-${src.status}`, status(src.status)),
      ttsButton(l.lang, 'wfw', stanza.lines.map(li => li.tokens.map(tok => tok.gloss[glossKey]).join(' ')).join('\n'), langName(l.lang, l.lang_name)),
    ),
    h('div.interlinear',
      stanza.lines.map(li =>
        h('div.il-line',
          li.tokens.map(tok =>
            h('a.il-word', {
              href: tok.lemma ? href(`/ord/${encodeURIComponent(tok.lemma)}`) : null,
              dataset: { tok: tok.id },
              title: tok.lemma ? `${headword(tok.lemma, tok.lemma_homonym)}${tok.lemma_pos ? ` (${posName(tok.lemma_pos)})` : ''}` : null,
            },
              h('span.il-src.medieval', { lang: 'non' }, tok.surface),
              h('span.il-gloss', { lang: l.lang }, tok.gloss[glossKey]),
            ),
          ),
        ),
      ),
    ),
    src && h('footer.layer-source', sourceName(src), license(src), glossKey === 'fo' && ` · ${t('stanza.foLexicon')}`),
  );
}

// Rad för rad: varje fornisländsk versrad med etymologisk översättning och förklaring.
function lineByLine(stanza, l, head) {
  const src = stanza.texts.find(x => x.layer === 'lines' && x.lang === l.lang);
  if (!src || !stanza.lines.length) return missing(l, head);
  const rows = src.text.split('\n').map(r => r.split(' ¦ '));
  return h('section.layer.layer-lines',
    head(h(`span.badge.badge-${src.status}`, status(src.status)), speechFor(stanza, l, { text: rows.map(r => r[0].replace(/[[\]]/g, '')).join('\n') })),
    h('ol.line-list',
      stanza.lines.map((li, i) =>
        h('li.line-item',
          h('div.text.medieval.line-src', { lang: 'non', dataset: { lang: 'non' } }, wrapWords(li.norm)),
          rows[i] && h('div.line-ety', { lang: l.lang }, rows[i][0]),
          rows[i]?.[1] && h('div.line-exp', rich(rows[i][1])),
        ),
      ),
    ),
    h('footer.layer-source', sourceName(src), license(src)),
  );
}

// Delar en text i ord (span.w) så att varje ord kan pekas på. {…} i diplomatarisk text
// markerar upplösta förkortningar och visas kursivt.
function wrapWords(text) {
  return text.split('\n').flatMap((line, li) => [
    li > 0 && '\n',
    ...line.split(/(\s+)/).map(part => {
      if (!part || /^\s+$/.test(part)) return part;
      const m = part.match(/^([^\p{L}\p{N}{]*)(.*?)([^\p{L}\p{N}}]*)$/u);
      const [, pre, core, post] = m ?? ['', '', part, ''];
      if (!core) return part;
      const inner = core.split(/(\{[^}]*\})/).map(p => (p.startsWith('{') ? h('i.exp', p.slice(1, -1)) : p));
      return [pre, h('span.w', { dataset: { w: core.replace(/[{}]/g, '') } }, inner), post];
    }),
  ]);
}

// Runor ord för ord, så att varje runord kan kopplas till sitt fornisländska ord.
function runicWords(text) {
  return text.split('\n').flatMap((line, li) => [
    li > 0 && '\n',
    ...line
      .split(/\s+/)
      .filter(w => toRunes(w))
      .flatMap((w, i) => [i > 0 && '\u16EB', h('span.w', { dataset: { w: w.replace(/[^\p{L}]/gu, ''), lang: 'non' } }, toRunes(w))]),
  ]);
}

// Pekare över ett ord i valfritt lager: markera motsvarande ord överallt och visa tooltip
// med översättningar (de valda lagrens språk) och grammatik.
function wordHover(root, stanza, workId) {
  const tokens = stanza.lines.flatMap(l => l.tokens);
  if (!tokens.length) return;
  const byId = new Map(tokens.map(t => [String(t.id), t]));
  const chosenLangs = () => {
    const langs = [...new Set(settings.layers.map(k => k.split(':')[0].replace('-old', '')))].filter(l => STUDY_LANGS.includes(l));
    return langs.length ? langs : [STUDY_LANGS.includes(uiLang()) ? uiLang() : 'en'];
  };

  const tokenFor = el => {
    if (el.classList.contains('il-word')) return byId.get(el.dataset.tok);
    if (el.dataset.tokId !== undefined) return byId.get(el.dataset.tokId) ?? null;
    const box = el.closest('[data-lang]');
    const lang = el.dataset.lang ?? box?.dataset.lang;
    if (!lang) return null;
    const words = [...(el.closest('.text') ?? root).querySelectorAll('.w')];
    const pos = words.length > 1 ? words.indexOf(el) / (words.length - 1) : 0;
    const t = matchToken(tokens, el.dataset.w, lang, pos);
    el.dataset.tokId = t ? t.id : '';
    return t;
  };
  const highlight = (t, on) => {
    root.querySelectorAll(`.il-word[data-tok="${t.id}"], .w[data-tok-id="${t.id}"]`).forEach(e => e.classList.toggle('hl', on));
  };

  let current = null;
  const enter = el => {
    const t = tokenFor(el);
    if (!t) return;
    if (current) highlight(current, false);
    current = t;
    // Koppla alla ord i lagren så att motsvarande ord markeras överallt.
    root.querySelectorAll('.w:not([data-tok-id])').forEach(w => tokenFor(w));
    highlight(t, true);
    showTooltip(el, t, {
      langs: chosenLangs(),
      forms: stanza.lemmaForms.get(t.lemma_id) ?? [],
      translations: stanza.lemmaTranslations.get(t.lemma_id) ?? {},
      entity: stanza.lemmaEntities.get(t.lemma_id),
      zoega: stanza.lemmaZoega.get(t.lemma_id),
      historic: stanza.lemmaHistoric.get(t.lemma_id),
      cognate: stanza.lemmaCognates.get(t.lemma_id),
      parts: stanza.compounds.parts.get(t.lemma_id),
      historicLangs: settings.layers.map(k => k.split(':')[0]).filter(c => c.endsWith('-old') && c !== 'en-old' && c !== 'no-old'),
      workId,
    });
  };
  const leave = () => {
    if (current) highlight(current, false);
    current = null;
    hideTooltip();
  };

  root.addEventListener('pointerover', e => {
    const el = e.target.closest('.w, .il-word');
    if (el && e.pointerType !== 'touch') enter(el);
  });
  root.addEventListener('pointerout', e => {
    const el = e.target.closest('.w, .il-word');
    if (el && !el.contains(e.relatedTarget)) leave();
  });
  // Pekskärm: första tryck visar tooltip, andra tryck på samma ord följer länken.
  root.addEventListener('click', e => {
    const el = e.target.closest('.w, .il-word');
    if (!el || !matchMedia('(hover: none)').matches) return;
    const t = tokenFor(el);
    if (t && current !== t) {
      e.preventDefault();
      enter(el);
    }
  });
}

function bookmarkButton(work, n) {
  const btn = h('button.icon-btn.bookmark', { type: 'button', 'aria-pressed': String(isBookmarked(work, n)), title: t('stanza.bookmark'), 'aria-label': t('stanza.bookmark') }, '★');
  btn.addEventListener('click', () => btn.setAttribute('aria-pressed', String(toggleBookmark(work, n))));
  return btn;
}

function noteButton(work, n, box) {
  return h('button.icon-btn', { type: 'button', title: t('stanza.note'), 'aria-label': t('stanza.note'), 'aria-expanded': String(!box().hidden), onclick: e => {
    const b = box();
    b.hidden = !b.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!b.hidden));
    if (!b.hidden) b.querySelector('textarea').focus();
  } }, '✎');
}

// Uppläsning: inspelning om sådan finns, annars talsyntes (js/components/speech.js).
function speechFor(stanza, l, text) {
  // Fornisländska lager (manuskript, normaliserad text, runor …) läses som den normaliserade texten.
  const file = stanza.audio.find(a => a.lang === l.lang && (a.layer === l.layer || (l.lang === 'non' && a.layer === 'norm')));
  const name = langName(l.lang, l.lang_name);
  if (file) return audioFileButton(file.path, file.reader ? `${name} (${t('stanza.readBy', { name: file.reader })})` : name);
  if (l.lang !== 'non') return ttsButton(l.lang, l.layer, text.text, name);
  const norm = stanza.lines.length ? stanza.lines.map(li => li.norm).join('\n') : stanza.texts.find(x => x.lang === 'non' && x.layer === 'norm')?.text;
  return norm ? ttsButton('non', 'norm', norm, name) : null;
}

const sourceName = x =>
  [sourceText(x.source_id, 'author', x.source_author), x.source_year && `(${x.source_year})`, `– ${sourceText(x.source_id, 'title', x.source_title)}`].filter(Boolean).join(' ');
const license = x => x.license && ` · ${sourceText(x.source_id, 'license', x.license)}`;

function missing(l, head) {
  if (!settings.showMissing) return null;
  const why = l.layer === 'textnote' ? t('stanza.missingTextnote') : t('stanza.missing');
  return h('section.layer.layer-missing', head(), h('p.muted', why));
}
