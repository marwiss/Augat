// Rekonstruerat uttal för fornisländska (ca 1200) som IPA, regelbaserat från normaliserad text.
// Fungerar för både isländsk skolnormalisering (ö, æ) och Finnur Jónssons (ǫ, ę, œ).
// Förenklingar: betoning på första stavelsen, ingen ljudlängd i obetonade stavelser.

const VOWELS = {
  a: 'a', á: 'aː', e: 'e', é: 'eː', ę: 'ɛ', i: 'i', í: 'iː', o: 'o', ó: 'oː', u: 'u', ú: 'uː',
  y: 'y', ý: 'yː', æ: 'ɛː', œ: 'øː', ø: 'ø', ö: 'ɔ', ǫ: 'ɔ', 'ǫ́': 'ɔː',
};
const DIPHTHONGS = { ei: 'ei̯', ey: 'ey̯', au: 'ɔu̯', ęi: 'ei̯' };
const isVowel = c => c in VOWELS;

function word(w) {
  const s = w.toLowerCase().normalize('NFC').replace(/[^a-záéíóúýæœøöǫęþð́]/g, '').replace(/ǫ́/g, 'ǫ́');
  if (!s) return '';
  let out = 'ˈ';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const next = s[i + 1];
    const prev = s[i - 1];
    const two = c + (next ?? '');
    if (DIPHTHONGS[two]) {
      out += DIPHTHONGS[two];
      i++;
      continue;
    }
    if (c === 'ǫ́') { out += 'ɔː'; continue; }
    if (isVowel(c)) {
      out += VOWELS[c];
      continue;
    }
    // Dubbelkonsonant → lång konsonant
    if (next === c) {
      out += cons(c, prev, s[i + 2], i === 0) + 'ː';
      i++;
      continue;
    }
    if (c === 'h' && next === 'v') { out += 'hw'; i++; continue; }
    if (c === 'n' && (next === 'g' || next === 'k')) { out += 'ŋ'; continue; }
    out += cons(c, prev, next, i === 0);
  }
  return out;
}

function cons(c, prev, next, initial) {
  const voicedNeighbours = (prev && (isVowel(prev) || 'lrmn'.includes(prev))) && (!next || isVowel(next) || 'lrmnðgd'.includes(next));
  switch (c) {
    case 'þ': return 'θ';
    case 'ð': return 'ð';
    case 'f': return initial ? 'f' : voicedNeighbours || !next ? 'v' : 'f';
    case 'g': return initial || prev === 'n' || prev === 'g' ? 'g' : 'ɣ';
    case 'v': return 'w';
    case 'j': return 'j';
    case 'x': return 'ks';
    case 'z': return 'ts';
    case 'r': return 'r';
    default: return c;
  }
}

export function toIpa(text) {
  return text
    .split('\n')
    .map(line => line.replace(/’s\b/g, ' es').split(/[\s\-–—]+/).map(word).filter(Boolean).join(' '))
    .filter(Boolean)
    .map(l => `[${l}]`)
    .join('\n');
}

// Omstavning för talsyntes utan isländsk röst: gör fornisländskan läsbar för en norsk/svensk röst.
const RESPELL = [
  [/hv/g, 'kv'], [/þ/g, 't'], [/ð/g, 'd'], [/ǫ́|ǫ/g, 'å'], [/ö/g, 'å'], [/œ/g, 'ø'], [/ę/g, 'e'],
  [/á/g, 'a'], [/é/g, 'e'], [/í/g, 'i'], [/ó/g, 'o'], [/ú/g, 'u'], [/ý/g, 'y'], [/au/g, 'æu'],
  [/ey/g, 'øy'], [/’s/g, ' es'], [/r\b/g, 'r'],
];
export function respellNorse(text) {
  let s = text.toLowerCase().normalize('NFC');
  for (const [re, to] of RESPELL) s = s.replace(re, to);
  return s;
}
