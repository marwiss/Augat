// Böjningstabell för ett uppslagsord: mönsterorden (paradigm, getParadigms i db.js) eller den härledda
// böjningen (inflection, getInflection). Former som finns i texterna (p.attested) visas i fetstil.
import { h } from '../dom.js';
import { t } from '../i18n.js';
import { posName } from '../grammar.js';

const CASES = ['nom', 'ack', 'dat', 'gen'];
const m = code => t(`morph.${code}`);

// rows: [rubrik, [[form, nyckel 'rad|kolumn'] …]]
function table(caption, cols, rows, attested) {
  return h('div.table-wrap',
    h('table.paradigm',
      caption && h('caption', caption),
      h('thead', h('tr', h('th', { scope: 'col' }, ''), cols.map(c => h('th', { scope: 'col' }, c)))),
      h('tbody', rows.map(([head, cells]) => h('tr', h('th', { scope: 'row' }, head), cells.map(([form, key]) => h('td.medieval', { class: attested?.has(key) ? 'attested' : null }, form ?? '–'))))),
    ),
  );
}

export function paradigmTable(p, { title = true } = {}) {
  const kind = [posName(p.pos), p.gender && m(p.gender), p.weak && m('sv'), p.strong && m('st')].filter(Boolean).join(', ');
  const parts = [];
  if (p.noun) {
    const nums = Object.keys(p.noun);
    parts.push(table(null, nums.map(m), CASES.map((c, i) => [m(c), nums.map(n => [p.noun[n][i], `${n}|${i}`])]), p.attested));
  }
  if (p.person) {
    const nums = Object.keys(p.person);
    parts.push(table(null, nums.map(m), CASES.map((c, i) => [m(c), nums.map(n => [p.person[n][i], `${n}|${i}`])]), p.attested));
  }
  if (p.gendered) {
    for (const num of Object.keys(p.gendered)) {
      const g = p.gendered[num];
      const gs = ['m', 'f', 'n'].filter(x => g[x]);
      parts.push(table(m(num), gs.map(m), CASES.map((c, i) => [m(c), gs.map(x => [g[x][i], `${num}.${x}|${i}`])]), p.attested));
    }
  }
  if (p.verb) {
    const tenses = Object.keys(p.verb);
    const persons = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'];
    parts.push(table(m('ind'), tenses.map(m), persons.map((ps, i) => [`${t(`person.${ps[0]}`)} ${m(ps.slice(1))}`, tenses.map(x => [p.verb[x][i], `${x}|${i}`])]), p.attested));
    if (p.pp) parts.push(h('p.muted', `${m('pp')}: `, h('span.medieval', p.pp)));
  }
  return h('section.paradigm-box',
    title && h('h3', h('span.medieval', p.lemma), h('span.muted', ` – ${kind}`)),
    parts,
  );
}
