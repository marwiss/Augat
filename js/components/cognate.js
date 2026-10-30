// Släktord (med äldre släktord som inte längre används) och förklaringar av sammansatta ord.
// Används av ordboken, tooltipen, flashkorten och strofvyns etymologiska lager.
import { h, rich } from '../dom.js';
import { href } from '../router.js';
import { t, has, uiLang, langNameInline } from '../i18n.js';
import { posName, describeMorph, headword } from '../grammar.js';

// Namnet på tiden för ett äldre släktord: fornsvenska, medelengelska, dialektalt …
export const histName = (period, lang) => (has(`hist.${period}.${lang}`) ? t(`hist.${period}.${lang}`) : t(`hist.${period}`));

// c: { word, note, hist_word, hist_period } för ett språk. Ger noder: släktordet, annars det äldre
// släktordet med † och tid ("†wīgan, fornengelska, används inte i dag"), annars "inget släktord".
export function cognateView(c, lang, { note = true } = {}) {
  if (!c) return [h('span.muted', t('tip.noCognate'))];
  const out = [];
  if (c.word) out.push(h('strong', c.word));
  else if (c.hist_word)
    out.push(h('strong.hist-cognate', { title: t('cognate.notInUse') }, `†${c.hist_word}`), h('span.muted', ` (${histName(c.hist_period, lang)}, ${t('cognate.notInUse')})`));
  else out.push(h('span.muted', t('tip.noCognate')));
  if (note && c.note) out.push(h('span.muted', ` – ${c.note}`));
  return out;
}

// Släktordet som kort text (etymologiska lager, quiz): ord, †äldre ord eller null.
export const cognateWord = c => c?.word ?? (c?.hist_word ? `†${c.hist_word}` : null);

const meaning = (translations, lang) => translations?.[lang] ?? translations?.sv ?? translations?.en ?? null;
const partLink = p => h('a.medieval', { href: href(`/ord/${encodeURIComponent(p.headword)}`) }, headword(p.headword, p.homonym));

// Kort form: "heims + kringla" (tooltip).
export function compoundShort(parts) {
  return parts.flatMap((p, i) => [i ? ' + ' : '', h('span.medieval', p.form)]);
}

// En del av ett sammansatt ord: formen, uppslagsordet och ordklassen, betydelsen, böjningen
// (med förklaring av genitiv i förleden), släktordet och en eventuell anteckning.
function partItem(p, info, lang, cogLang) {
  const tr = meaning(info.translations.get(p.id), lang);
  const cog = info.cognates.get(p.id)?.[cogLang];
  const morph = p.morph && p.morph !== 'stam' ? p.morph : null;
  return h('li',
    h('strong.medieval', p.form), ' – ',
    rich(t('compound.from', { pos: posName(p.pos) }), { lemma: partLink(p) }),
    tr && [': ', h('span', `’${tr.split(', ').slice(0, 2).join(', ')}’`)], '.',
    morph && [' ', rich(t('compound.formIs', { form: p.form, morph: describeMorph(morph).join(' ') }))],
    morph?.includes('gen') && [' ', rich(t('compound.gen'))],
    h('div.compound-cognate', h('span.muted', `${t('tip.cognate', { lang: langNameInline(cogLang) })} `), cognateView(cog, cogLang)),
    p.notes?.[lang] && h('p.muted', rich(p.notes[lang])),
  );
}

// Förklaringen av ett sammansatt ord (ordboken): betydelse, delarna och varje del för sig.
export function compoundExplanation(word, translations, info, parts, { lang = uiLang(), cogLang = 'sv' } = {}) {
  if (!parts?.length) return null;
  const m = meaning(translations, lang);
  const intro = m ? t('compound.introMeaning', { word, meaning: m.split(', ').slice(0, 2).join('” / ”') }) : t('compound.introPlain', { word });
  return h('section.compound',
    h('h3', t('compound.title')),
    h('p', rich(intro), ' ', rich(t('compound.split'), { parts: h('span', compoundShort(parts)) })),
    h('ol.compound-parts', parts.map(p => partItem(p, info, lang, cogLang))),
  );
}

// Sammansatta ord i en strof, för de etymologiska lagren: "bróðurbani = bróður (bróðir) + bani".
export function compoundList(tokens, info, lang) {
  const seen = new Set();
  const items = [];
  for (const tok of tokens) {
    const parts = tok.lemma_id && info.parts.get(tok.lemma_id);
    if (!parts || seen.has(tok.lemma_id)) continue;
    seen.add(tok.lemma_id);
    items.push(h('li',
      h('span.medieval', headword(tok.lemma, tok.lemma_homonym)), ' = ',
      parts.flatMap((p, i) => {
        const cog = info.cognates.get(p.id)?.[lang];
        const word = cognateWord(cog);
        return [
          i ? ' + ' : '',
          h('span.medieval', p.form),
          p.form !== p.headword ? h('span.muted', ` (${headword(p.headword, p.homonym)}${p.morph && p.morph !== 'stam' ? `, ${describeMorph(p.morph).join(' ')}` : ''})`) : '',
          word ? [' ', h('span', `‹${word}›`)] : '',
        ];
      }),
    ));
  }
  return items.length ? h('div.compound-list', h('div.muted', t('compound.inStanza')), h('ul', items)) : null;
}
