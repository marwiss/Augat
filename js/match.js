// Kopplar ett ord i valfritt textlager till ett ord (token) i strofens glosade originaltext.
// Fornisländska/isländska lager jämförs mot den normaliserade formen, översättningar
// mot glosorna på samma språk. Likhet (Levenshtein) vägs mot ordets position i raden/strofen.
import { fold } from './fold.js';

const SMALLCAPS = { 'ɴ': 'nn', 'ʀ': 'rr', 'ɢ': 'gg', 'ᴍ': 'mm', 'ꜱ': 'ss', 'ᴋ': 'kk', 'ᴛ': 'tt', 'ɪ': 'i', 'ᴀ': 'a', 'ᴇ': 'e', 'ᴏ': 'o', 'ᴠ': 'v' };

// Grov "skelettform" för fornnordiska stavningar: manuskript, normaliserad och modern isländska.
function skeletonNorse(w) {
  let s = w
    .replace(/[ɴʀɢᴍꜱᴋᴛɪᴀᴇᴏᴠ]/g, c => SMALLCAPS[c])
    .replace(/ꜹ/g, 'o')
    .replace(/ᛘ/g, 'madr')
    .replace(/[{}]/g, '');
  s = fold(s)
    .replace(/th/g, 'd')
    .replace(/[vw]/g, 'u')
    .replace(/[cq]/g, 'k')
    .replace(/[jy]/g, 'i')
    .replace(/z$/, 'sk')
    .replace(/ur$/, 'r') // modern isländska: maður ~ maðr
    .replace(/^eg$/, 'ek')
    .replace(/^og$/, 'ok')
    .replace(/^ad$/, 'at');
  return s.replace(/(.)\1+/g, '$1');
}

const skeletonModern = w => fold(w).replace(/(.)\1+/g, '$1');

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  let sim = 1 - d[m][n] / Math.max(m, n);
  // Böjda former delar ofta stam: dörr/dörrar, gäst/gästen
  const min = Math.min(m, n);
  if (min >= 3 && (a.startsWith(b) || b.startsWith(a))) sim = Math.max(sim, 0.8);
  return sim;
}

const NORSE = new Set(['non', 'is', 'no-old', 'sv-old', 'da-old', 'svr-old', 'gut-old', 'urn-old']);

// tokens: alla ord i strofen i ordning [{ norm, gloss: { sv, … } }]
// word: ordet som pekas på, lang: lagrets språk, position: ordets relativa läge 0–1 i lagret
export function matchToken(tokens, word, lang, position) {
  const norse = NORSE.has(lang);
  const sk = norse ? skeletonNorse(word) : skeletonModern(word);
  if (!sk) return null;
  const glossLang = { 'sv-old': 'sv', 'da-old': 'da', 'no-old': 'no', 'en-old': 'en' }[lang] ?? lang;
  let best = null;
  let bestScore = -Infinity;
  tokens.forEach((t, i) => {
    const candidates = norse ? [t.norm] : (t.gloss[glossLang] ?? '').split(/\s+/).filter(x => !/^\(.*\)$/.test(x));
    const rel = tokens.length > 1 ? i / (tokens.length - 1) : 0;
    for (const c of candidates) {
      const sim = similarity(sk, norse ? skeletonNorse(c) : skeletonModern(c));
      const score = sim - (norse ? 0.35 : 0.15) * Math.abs(rel - position);
      if (score > bestScore) [best, bestScore] = [t, score];
    }
  });
  // Urnordiskan skiljer sig mest i form; där väger ordets position tyngre.
  const threshold = lang === 'urn-old' ? 0.3 : norse ? 0.45 : 0.6;
  return bestScore >= threshold ? best : null;
}
