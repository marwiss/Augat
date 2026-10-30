// Transkription av normaliserad fornisländska till yngre futhark (långkvistrunor).
// Anakronistisk men lärorik: Codex Regius är skriven med latinska bokstäver.
//
// Regler (vikingatida bruk):
//  - 16 runor; tonande/tonlösa konsonanter delar runa (b/p, d/t, g/k).
//  - a/á/æ → ᛅ; e/é/i/í/j → ᛁ; o/ó/ǫ/ø/œ/ö → ᚬ; u/ú/v/w/y/ý → ᚢ.
//  - Ordslutande -r efter vokal eller konsonant (av urnordiskt -z) → ᛦ; -rr → ᚱ.
//  - Dubbelteckning förekommer inte: samma runa två gånger i rad skrivs en gång.
//  - Ord skiljs med ᛫.

const MAP = {
  a: 'ᛅ', á: 'ᛅ', æ: 'ᛅ', ę: 'ᛁ',
  e: 'ᛁ', é: 'ᛁ', i: 'ᛁ', í: 'ᛁ', j: 'ᛁ',
  o: 'ᚬ', ó: 'ᚬ', ǫ: 'ᚬ', ø: 'ᚬ', œ: 'ᚬ', ö: 'ᚬ',
  u: 'ᚢ', ú: 'ᚢ', v: 'ᚢ', w: 'ᚢ', y: 'ᚢ', ý: 'ᚢ',
  b: 'ᛒ', p: 'ᛒ', d: 'ᛏ', t: 'ᛏ', g: 'ᚴ', k: 'ᚴ', q: 'ᚴ', c: 'ᚴ',
  þ: 'ᚦ', ð: 'ᚦ', f: 'ᚠ', h: 'ᚼ', l: 'ᛚ', m: 'ᛘ', n: 'ᚾ', r: 'ᚱ', s: 'ᛋ', z: 'ᛋ', x: 'ᚴᛋ',
};

export const SEPARATOR = '᛫';

function word(w) {
  // ǫ́ och liknande: ta bort kombinerande accenter men behåll ǫ/ę
  let s = w.toLowerCase().normalize('NFC').replace(/́/g, '');
  s = s.replace(/[^a-záéíóúýæœøöǫęþðwxzq]/g, '');
  if (!s) return '';
  const finalR = /[^r]r$/.test(s);
  let out = '';
  for (const ch of s) {
    const r = MAP[ch] ?? MAP[ch.normalize('NFD')[0]] ?? '';
    for (const rune of r) if (out.at(-1) !== rune) out += rune;
  }
  if (finalR && out.endsWith('ᚱ')) out = out.slice(0, -1) + 'ᛦ';
  return out;
}

export function toRunes(text) {
  return text
    .split('\n')
    .map(line =>
      line
        .replace(/’s\b/g, ' es') // Finnur Jónssons sammandragning ’s = es
        .split(/[\s\-–—]+/)
        .map(word)
        .filter(Boolean)
        .join(SEPARATOR),
    )
    .filter(Boolean)
    .join('\n');
}

// Runsvenska (vikingatida östnordiska) med kortkvistrunor, som på många svenska runstenar
// (Rökstenen m.fl.). ʀ (av urnordiskt *z) skrivs med egen runa; æi/øy/au som diftonger.
const SHORT = { 'ᚼ': 'ᚽ', 'ᚾ': 'ᚿ', 'ᛅ': 'ᛆ', 'ᛋ': 'ᛌ', 'ᛏ': 'ᛐ', 'ᛒ': 'ᛓ', 'ᛦ': 'ᛧ', 'ᛘ': 'ᛙ', 'ᚬ': 'ᚭ' };
export function toShortTwig(text) {
  return text
    .split('\n')
    .map(line =>
      line.split(/[\s\-–—]+/).map(w => {
        const s = w.toLowerCase().replace(/[^a-zæøåäöþðʀ]/g, '');
        let out = '';
        for (const ch of s) {
          const r = ch === 'ʀ' ? 'ᛦ' : (MAP[ch] ?? (ch === 'å' ? 'ᚬ' : ch === 'ä' ? 'ᛅ' : ''));
          for (const rune of r) if (out.at(-1) !== rune) out += rune;
        }
        return [...out].map(c => SHORT[c] ?? c).join('');
      }).filter(Boolean).join(':'),
    )
    .filter(Boolean)
    .join('\n');
}

// Urnordiska med äldre futhark (24 runor). Vokallängd skrivs inte; ng har egen runa.
const ELDER = {
  a: 'ᚨ', ā: 'ᚨ', b: 'ᛒ', d: 'ᛞ', e: 'ᛖ', ē: 'ᛖ', f: 'ᚠ', g: 'ᚷ', h: 'ᚺ', i: 'ᛁ', ī: 'ᛁ', j: 'ᛃ', k: 'ᚲ', c: 'ᚲ', q: 'ᚲ',
  l: 'ᛚ', m: 'ᛗ', n: 'ᚾ', o: 'ᛟ', ō: 'ᛟ', p: 'ᛈ', r: 'ᚱ', ʀ: 'ᛉ', z: 'ᛉ', s: 'ᛊ', t: 'ᛏ', þ: 'ᚦ', ð: 'ᛞ',
  u: 'ᚢ', ū: 'ᚢ', w: 'ᚹ', v: 'ᚹ', y: 'ᚢ', x: 'ᚲᛊ', æ: 'ᚨ', ø: 'ᛟ', ö: 'ᛟ',
};
export function toElderFuthark(text) {
  return text
    .split('\n')
    .map(line =>
      line.split(/[\s\-–—]+/).map(w => {
        const s = w.toLowerCase().normalize('NFC').replace(/ng/g, 'ŋ');
        let out = '';
        for (const ch of s) out += ch === 'ŋ' ? 'ᛜ' : (ELDER[ch] ?? ELDER[ch.normalize('NFD')[0]] ?? '');
        return out;
      }).filter(Boolean).join('᛬'),
    )
    .filter(Boolean)
    .join('\n');
}
