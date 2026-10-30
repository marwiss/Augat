// Regelbaserade rekonstruktioner av strofen på fornnorska, fornsvenska och forndanska
// (omkring 1300) ur normaliserad fornisländska. Detta är INTE historiska texter – Hávamál
// finns inte bevarad på dessa språk – utan en illustration av hur orden skulle ha sett ut
// efter respektive språks kända ljud- och stavningsutveckling. Ordförrådet byts bara ut
// för några vanliga funktionsord; syntax och ordval är i övrigt fornisländskans.

const ACUTE = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y' };
export const dropAcute = s => s.replace(/[áéíóúý]/g, c => ACUTE[c]);

// Behåll versal i början av ordet.
export function keepCase(orig, out) {
  return orig[0] && orig[0] !== orig[0].toLowerCase() && out ? out[0].toUpperCase() + out.slice(1) : out;
}

// Tillämpa en ordfunktion på varje ord i en rad, med skiljetecken intakta.
function mapWords(line, fn) {
  return line.replace(/[\p{L}’]+/gu, w => keepCase(w, fn(w.toLowerCase())));
}

const firstVowel = w => (w.match(/[aeiouyæœøöǫáéíóúý]/) ?? [''])[0];

// --- Fornnorska -------------------------------------------------------------
const ONW_WORDS = { ek: 'ek', ok: 'ok', mér: 'mér', vér: 'vér' };
function oldNorwegian(w) {
  if (ONW_WORDS[w]) return dropAcute(ONW_WORDS[w]);
  let s = w.replace(/^h([lnr])/, '$1'); // hlaupa > laupa, hringr > ringr
  const fv = firstVowel(s);
  s = s.replace(/[öǫ]/g, 'o').replace(/œ/g, 'ø');
  // Vokalharmoni i ändelser: efter e, o, ø skrivs e/o i obetonad stavelse, annars i/u.
  if (/[eéoóøœö]/.test(fv)) {
    // Endast efter den första (betonade) vokalgruppen, så att diftonger som ei/ey lämnas orörda.
    const m = s.match(/^[^aeiouyæøáéíóúý]*[aeiouyæøáéíóúý]+/);
    if (m) {
      const head = m[0];
      s = head + s.slice(head.length).replace(/i(?=[^aeiouyæø]*$)/, 'e').replace(/u(?=[^aeiouyæø]*$)/, 'o');
    }
  }
  return dropAcute(s);
}

// --- Fornsvenska ------------------------------------------------------------
const OSW_WORDS = {
  ek: 'iak', vera: 'vara', er: 'ær', eru: 'æru', hann: 'han', eigi: 'ey', ekki: 'ækki', mér: 'mær',
  þér: 'þær', sér: 'sær', við: 'viþ', því: 'þy', þat: 'þæt', sá: 'sa', sú: 'su', nú: 'nu', ef: 'æf',
  mjök: 'mykit', ok: 'ok', en: 'æn', at: 'at', ór: 'ur', mik: 'mik', þik: 'þik', sik: 'sik',
};
function oldSwedish(w) {
  if (OSW_WORDS[w]) return OSW_WORDS[w];
  let s = w
    .replace(/ei([nl])\1$/, 'e$1') // steinn > sten, heill > hel (lång vokal + enkel konsonant)
    .replace(/ei/g, 'e')
    .replace(/ey/g, 'ø')
    .replace(/au/g, 'ø')
    .replace(/^([^aeiouyæøáéíóúýöǫ]+)j[aá]/, '$1iæ') // brytning i betonad stavelse: fjall > fiæll
    .replace(/^([^aeiouyæøáéíóúýöǫ]+)j[öǫ]/, '$1io')
    .replace(/[öǫ]/g, 'a')
    .replace(/œ/g, 'ø');
  s = dropAcute(s);
  s = s.replace(/(?<!^)ð/g, 'þ').replace(/^ð/, 'þ');
  s = s.replace(/([^aeiouyæø])r$/, '$1er'); // maðr > maþer
  s = s.replace(/(?<=[aeiouyæø])g(?=[aeiouyæø]|$)/g, 'gh');
  s = s.replace(/^kv/, 'qv').replace(/j/g, 'i');
  return s;
}

// --- Forndanska -------------------------------------------------------------
const ODA_WORDS = {
  ek: 'iæk', vera: 'wæræ', er: 'ær', eru: 'æræ', hann: 'han', eigi: 'ey', ekki: 'ækki', mér: 'mæk',
  þér: 'thæk', sér: 'sik', við: 'with', því: 'thy', þat: 'thæt', sá: 'sa', nú: 'nu', ef: 'æf',
  ok: 'ok', en: 'æn', at: 'at', ór: 'ur', mjök: 'myket',
};
function oldDanish(w) {
  if (ODA_WORDS[w]) return ODA_WORDS[w];
  let s = w
    .replace(/ei([nl])\1$/, 'e$1') // steinn > sten
    .replace(/ei/g, 'e')
    .replace(/ey/g, 'ø')
    .replace(/au/g, 'ø')
    .replace(/^([^aeiouyæøáéíóúýöǫ]+)j[aá]/, '$1iæ') // brytning i betonad stavelse: fjall > fiæll
    .replace(/^([^aeiouyæøáéíóúýöǫ]+)j[öǫ]/, '$1io')
    .replace(/[öǫ]/g, 'a')
    .replace(/œ/g, 'ø');
  s = dropAcute(s);
  s = s.replace(/[þð]/g, 'th');
  s = s.replace(/([^aeiouyæø])r$/, '$1ær');
  // Försvagning av ändelsevokaler: -a/-i/-u > -æ i obetonad slutstavelse
  if ((s.match(/[aeiouyæø]+/g) ?? []).length > 1) s = s.replace(/[aiu](?=[^aeiouyæø]*$)/, 'æ');
  // Lenition efter vokal: p > b, t > th, k > gh (bók > bogh, út > uth)
  s = s.replace(/(?<=[aeiouyæø])p(?=[aeiouyæør]|$)/g, 'b')
    .replace(/(?<=[aeiouyæø])t(?=[aeiouyæø]|$)/g, 'th')
    .replace(/(?<=[aeiouyæø])k(?=[aeiouyæø]|$)/g, 'gh');
  s = s.replace(/^v/, 'w').replace(/^kv/, 'qu').replace(/j/g, 'i');
  return s;
}

const RULES = { 'no-old': oldNorwegian, 'sv-old': oldSwedish, 'da-old': oldDanish };

// Ett enskilt ord (gemener) enligt reglerna för fornnorska, fornsvenska eller forndanska.
export const reconstructWord = (w, lang) => RULES[lang](w);

export function reconstructLines(lines, lang) {
  return lines.map(l => mapWords(l, RULES[lang])).join('\n');
}

// Fornengelska: ord för ord via uppslagsord → fornengelskt ord (grundform);
// ord utan motsvarighet i ordlistan visas som [engelsk glosa].
export function oldEnglishLines(lines, oe) {
  return lines
    .map(l => l.tokens.map(t => oe.get(t.lemmaKey) ?? `[${t.gloss}]`).join(' '))
    .join('\n');
}
