// Tolkning av ordklass- och morfologikoder (token.morph och lemma.pos i databasen).
import { t, has } from './i18n.js';

// Uppslagsord med homonymnummer (marr¹, marr²) när flera ord har samma huvudord och ordklass.
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const headword = (word, n) => (word && n ? `${word}${String(n).replace(/\d/g, d => SUP[d])}` : word ?? '');

export const posName = code => (code && has(`pos.${code}`) ? t(`pos.${code}`) : code ?? '');
const codeName = code => (has(`morph.${code}`) ? t(`morph.${code}`) : code);

// 'pres.ind.3sg.mp' → ['presens', 'indikativ', '3:e person singular', 'mediopassiv']
export function describeMorph(code) {
  if (!code) return [];
  return code.split('.').map(part => {
    const p = part.match(/^([123])(sg|du|pl)$/);
    if (p) return `${t(`person.${p[1]}`)} ${codeName(p[2])}`;
    return codeName(part);
  });
}

// Grammatiska fakta på uppslagsordsnivå som går att härleda ur analyserna:
// genus för substantiv, belagda verbformer.
export function lemmaFacts(pos, forms) {
  const facts = [];
  if (pos === 'n') {
    const g = new Set(forms.map(f => f.morph?.split('.')[0]).filter(x => ['m', 'f', 'n'].includes(x)));
    if (g.size === 1) facts.push(t('facts.gender', { g: codeName([...g][0]) }));
  }
  if (pos === 'v') {
    const tenses = new Set(forms.flatMap(f => (f.morph ?? '').split('.')).filter(x => ['pres', 'pret', 'inf', 'pp', 'prp', 'imp'].includes(x)));
    if (tenses.size) facts.push(t('facts.attested', { list: [...tenses].map(codeName).join(', ') }));
  }
  return facts;
}
