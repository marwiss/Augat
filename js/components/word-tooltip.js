// Tooltip med översättningar och grammatik för ett ord. En enda tooltip delas av hela sidan.
import { h } from '../dom.js';
import { href } from '../router.js';
import { posName, describeMorph, lemmaFacts, headword } from '../grammar.js';
import { t, langName, langNameInline } from '../i18n.js';
import { cognateLang } from '../db.js';
import { STUDY_LANGS } from '../state.js';
import { wordButton } from './speech.js';
import { cognateView, compoundShort } from './cognate.js';

let tip = null;
let hideTimer = null;

function ensure() {
  if (tip) return tip;
  tip = h('div.word-tip', { role: 'tooltip', hidden: true });
  tip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  tip.addEventListener('pointerleave', () => hideTooltip());
  document.body.append(tip);
  return tip;
}

// token: { surface, norm, lemma, lemma_pos, morph, gloss: { sv, da, no, en }, lemma_id }
// opts: { langs: [...], forms: [{ norm, morph, n }], workId }
export function showTooltip(anchor, token, opts) {
  const el = ensure();
  clearTimeout(hideTimer);
  const langs = opts.langs.length ? opts.langs : STUDY_LANGS;
  const grammar = describeMorph(token.morph);
  const forms = opts.forms ?? [];
  const facts = lemmaFacts(token.lemma_pos, forms);

  el.replaceChildren(...[
    h('div.tip-head',
      h('span.tip-word.medieval', token.norm),
      token.lemma && (token.lemma !== token.norm || token.lemma_homonym) && h('span.tip-lemma', ' ← ', h('span.medieval', headword(token.lemma, token.lemma_homonym))),
      token.lemma && wordButton(token.lemma),
    ),
    h('div.tip-pos', [posName(token.lemma_pos), ...facts].filter(Boolean).join(' · ')),
    grammar.length ? h('div.tip-morph', grammar.join(', ')) : h('div.tip-morph.muted', t('tip.uninflected')),
    h('dl.tip-gloss', langs.filter(l => token.gloss[l]).map(l => [h('dt', langName(l)), h('dd', token.gloss[l])])),
    // Etymologiskt närmaste svenska ord (släktord), med anteckning om betydelse och bruk.
    // Finns inget släktord i dag visas ett äldre släktord med † och tid.
    opts.cognate && h('div.tip-base',
      h('div.muted', t('tip.cognate', { lang: langNameInline(cognateLang()) })),
      h('div', cognateView(opts.cognate, cognateLang())),
    ),
    // Sammansatta ord: delarna (förklaras var för sig i ordboken).
    opts.parts?.length > 0 && h('div.tip-base', h('span.muted', `${t('compound.short')} `), compoundShort(opts.parts),
      h('span.muted', ` (${opts.parts.map(p => headword(p.headword, p.homonym)).join(' + ')})`)),
    // Historiska former för de valda historiska lagren, med källa (Söderwall, Wiktionary, Rundata eller regel).
    opts.historic && opts.historicLangs?.some(l => opts.historic[l]) &&
      h('div.tip-base',
        h('div.muted', t('tip.historic')),
        h('dl.tip-gloss', [...new Set(opts.historicLangs)].filter(l => opts.historic[l]).map(l => [
          h('dt', langName(l)),
          h('dd', h('span.medieval', opts.historic[l].form), ' ', h('span.muted', `(${opts.historic[l].source === 'regel' ? t('tip.rule') : opts.historic[l].source})`)),
        ])),
      ),
    opts.translations && Object.keys(opts.translations).length > 0 &&
      h('div.tip-base',
        h('div.muted', t('tip.base', { lemma: headword(token.lemma, token.lemma_homonym) })),
        h('dl.tip-gloss', langs.filter(l => opts.translations[l]).map(l => [h('dt', langName(l)), h('dd', opts.translations[l])])),
      ),
    forms.length > 1 &&
      h('div.tip-forms',
        h('div.muted', t('tip.forms')),
        h('ul', forms.map(f =>
          h('li', { class: f.norm.toLowerCase() === token.norm.toLowerCase() && f.morph === token.morph ? 'current' : null },
            h('span.medieval', f.norm), ' ', h('span.muted', describeMorph(f.morph).join(', ') || t('tip.uninflected')), f.n > 1 ? ` ×${f.n}` : ''),
        )),
      ),
    opts.zoega &&
      h('div.tip-zoega', h('span.muted', t('tip.zoega')), zoegaHead(opts.zoega, token.lemma)),
    opts.entity &&
      h('div.tip-entity',
        h('a', { href: href(`/register/${opts.entity.id}`) }, opts.entity.name), ': ',
        (opts.entity.description ?? '').split(/(?<=\.) /)[0],
      ),
    token.lemma && h('a.tip-link', { href: href(`/ord/${encodeURIComponent(token.lemma)}`) }, t('tip.open')),
  ].filter(Boolean));
  el.hidden = false;

  // Placera under ordet, eller ovanför om det inte får plats.
  const r = anchor.getBoundingClientRect();
  const tw = Math.min(340, window.innerWidth - 32);
  el.style.width = `${tw}px`;
  const left = Math.max(16, Math.min(window.innerWidth - tw - 16, r.left + r.width / 2 - tw / 2));
  el.style.left = `${left + window.scrollX}px`;
  const below = r.bottom + 8;
  const th = el.offsetHeight;
  const top = below + th > window.innerHeight - 8 && r.top - th - 8 > 0 ? r.top - th - 8 : below;
  el.style.top = `${top + window.scrollY}px`;
}

// Början av Zoëgas artikel: böjningsuppgifter och första betydelsen (högst ~180 tecken).
function zoegaHead(text, lemma) {
  const first = text.split(' ‖ ')[0].replace(/~/g, lemma ?? '~');
  const cut = first.search(/\s2\)/);
  const s = cut > 0 ? first.slice(0, cut) : first;
  return s.length > 180 ? `${s.slice(0, 177).replace(/\s\S*$/, '')} …` : s;
}

export function hideTooltip(delay = 120) {
  if (!tip) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => (tip.hidden = true), delay);
}
