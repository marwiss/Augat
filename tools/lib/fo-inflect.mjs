// Böjer ett färöiskt släktord efter den fornisländska ordformens morfologiska analys, för lagret
import { inflector } from './inflect-common.mjs';
// "Färöiska – ord för ord, etymologiskt". Färöiskan har behållit mycket av fornspråkets böjning,
// så den fornisländska ändelsen (onForm) används som ledtråd till böjningsklass. Enkla regler och
// en tabell för vanliga oregelbundna ord; kasus utom genitiv återges inte.

// Verb: [presens 3 sg, preteritum sg, perfekt particip]
const VERBS = {
  vera: ['er', 'var', 'verið'], hava: ['hevur', 'hevði', 'havt'], vita: ['veit', 'visti', 'vitað'], skula: ['skal', 'skuldi', 'skulað'],
  mega: ['má', 'mátti', 'mátt'], kunna: ['kann', 'kundi', 'kunnað'], vilja: ['vil', 'vildi', 'viljað'], munnu: ['man', 'mundi', 'munnað'],
  koma: ['kemur', 'kom', 'komið'], sita: ['situr', 'sat', 'sitið'], bera: ['ber', 'bar', 'borið'], geva: ['gevur', 'gav', 'givið'],
  taka: ['tekur', 'tók', 'tikið'], láta: ['letur', 'læt', 'látið'], finna: ['finnur', 'fann', 'funnið'], drekka: ['drekkur', 'drakk', 'drukkið'],
  doyggja: ['doyr', 'doyði', 'deyður'], búgva: ['býr', 'búði', 'búð'], liggja: ['liggur', 'lá', 'ligið'], standa: ['stendur', 'stóð', 'staðið'],
  tiga: ['tegur', 'tagdi', 'tagt'], bíða: ['bíðar', 'beið', 'biðið'], eta: ['etur', 'át', 'etið'], sova: ['svevur', 'svav', 'sovið'],
  verða: ['verður', 'varð', 'vorðið'], siga: ['sigur', 'segði', 'sagt'], kvøða: ['kvøður', 'kvað', 'kveðið'], eita: ['eitur', 'æt', 'eitið'],
  biðja: ['biður', 'bað', 'biðið'], falla: ['fellur', 'fell', 'fallið'], hanga: ['hongur', 'hekk', 'hangað'], læa: ['lær', 'ló', 'læð'],
  høgga: ['høggur', 'hjó', 'høgdur'], ríða: ['ríður', 'reið', 'riðið'], bíta: ['bítur', 'beit', 'bitið'], njóta: ['nýtur', 'naut', 'notið'],
  flúgva: ['flýgur', 'fleyg', 'flogið'], skjóta: ['skjýtur', 'skeyt', 'skotið'], vinna: ['vinnur', 'vann', 'vunnið'], brenna: ['brennur', 'brann', 'brunnið'],
  trúgva: ['trýr', 'trúði', 'trúð'], fara: ['fer', 'fór', 'farið'], stjala: ['stjelur', 'stjól', 'stolið'], vaksa: ['veksur', 'vaks', 'vaksið'],
  bjóða: ['býður', 'bjóð', 'boðið'], bróta: ['brýtur', 'breyt', 'brotið'], nema: ['nemur', 'nam', 'numið'], spyrja: ['spyr', 'spurdi', 'spurt'],
  liva: ['livir', 'livdi', 'livað'], halda: ['heldur', 'helt', 'hildið'], gala: ['galar', 'gól', 'galið'], tola: ['tolir', 'toldi', 'tolað'],
  skoða: ['skoðar', 'skoðaði', 'skoðað'], lesa: ['lesur', 'las', 'lisið'], møta: ['møtir', 'møtti', 'møtt'], leggja: ['leggur', 'legði', 'lagt'],
  fylgja: ['fylgir', 'fylgdi', 'fylgt'], telja: ['telur', 'taldi', 'talt'], gjalda: ['geldur', 'galt', 'goldið'], kenna: ['kennir', 'kendi', 'kent'],
  senda: ['sendir', 'sendi', 'sent'], søkja: ['søkir', 'søkti', 'søkt'], bresta: ['brestur', 'brast', 'brostið'], troða: ['treður', 'trað', 'troðið'],
  renna: ['rennur', 'rann', 'runnið'], síggja: ['sær', 'sá', 'sæð'], geta: ['getur', 'gat', 'givið'], ganga: ['gongur', 'gekk', 'gingið'],
  tykja: ['tykir', 'tókti', 'tókt'], fáa: ['fær', 'fekk', 'fingið'], hoyra: ['hoyrir', 'hoyrdi', 'hoyrt'], rísa: ['rísur', 'reis', 'risið'],
  vega: ['vegur', 'vá', 'vigið'], tiggja: ['tiggur', 'tá', 'tigið'], eiga: ['eigur', 'átti', 'átt'], vaða: ['veður', 'óð', 'vaðið'],
  duga: ['dugir', 'dugdi', 'dugað'], kjósa: ['kýs', 'keys', 'kosið'], verpa: ['verpur', 'varp', 'vorpið'], níga: ['nígur', 'neig', 'nigið'],
};

// Substantiv med oregelbunden plural.
const PLURAL = {
  maður: 'menn', fótur: 'føtur', hond: 'hendur', nátt: 'nætur', kúgv: 'kýr', sonur: 'synir', faðir: 'feðrar', bróðir: 'brøður',
  barn: 'børn', orð: 'orð', vápn: 'vápn', lík: 'lík', ting: 'ting', ár: 'ár', høvd: 'høvd', træ: 'træ', svín: 'svín',
  gestur: 'gestir', vinur: 'vinir', óvinur: 'óvinir', frændi: 'frændur', fjandi: 'fíggindar', dvørgur: 'dvørgar', systir: 'systrar',
  bók: 'bøkur', rót: 'røtur', tonn: 'tenn', gátt: 'gáttir', kona: 'konur', moy: 'moyggjar', sól: 'sólir', eyga: 'eygu', oyra: 'oyru', hjarta: 'hjørtu',
};

// Adjektiv: [komparativ, superlativ]
const COMPARE = {
  góður: ['betri', 'bestur'], illur: ['verri', 'verstur'], mikil: ['meiri', 'mestur'], lítil: ['minni', 'minstur'],
  gamal: ['eldri', 'elstur'], ungur: ['yngri', 'yngstur'], fáur: ['færri', 'fæstur'], høgur: ['hægri', 'hægstur'],
};

// Preteritopresentia: 1 sg = 3 sg (eg veit, eg skal).
const PRETPRES = new Set(['vita', 'skula', 'mega', 'kunna', 'vilja', 'munnu', 'eiga']);

// Preteritum plural för starka verb (svaga får -u: kallaðu, høvdu).
const PRET_PL = {
  vera: 'vóru', koma: 'komu', fara: 'fóru', ganga: 'gingu', verða: 'vórðu', sita: 'sótu', taka: 'tóku', bera: 'bóru',
  geva: 'góvu', standa: 'stóðu', finna: 'funnu', drekka: 'drukku', síggja: 'sóu', fáa: 'fingu', liggja: 'lógu', biðja: 'báðu',
  hava: 'høvdu', vita: 'vistu', skula: 'skuldu', kunna: 'kundu', vilja: 'vildu', munnu: 'mundu',
};

// Oregelbunden genitiv singular.
const GEN = { maður: 'mans', faðir: 'faðirs', bróðir: 'bróðurs', hond: 'handar', nátt: 'náttar' };

const stemOf = w => w.replace(/(ur|ir|i|a)$/, '');

function verb(word, parts, onForm) {
  // Mediopassiva grundformer (tykjast, eignast) böjs som grundverbet + -st.
  if (/ast$/.test(word)) return verb(word.slice(0, -2), parts.includes('mp') ? parts : [...parts, 'mp'], onForm);
  const has = p => parts.includes(p);
  const irr = VERBS[word];
  const stem = word.replace(/a$/, '');
  let out;
  if (has('inf')) out = word;
  else if (has('pp')) {
    if (irr) out = /inn$/.test(onForm) ? irr[2].replace(/ið$/, 'in') : irr[2];
    else if (/at$/.test(onForm)) out = stem + 'að';
    else if (/(aðr|aðir|aðan|aða)$/.test(onForm)) out = stem + 'aður';
    else if (/(inn|in|nir|na)$/.test(onForm)) out = stem + 'in';
    else if (/it$/.test(onForm)) out = stem + 'ið';
    else out = stem + 'aður';
    // Adjektiviskt particip kongruerar: skapt (n), skapaðir (m pl).
    if (/aður$/.test(out) && parts.includes('n')) out = out.replace(/aður$/, 'að');
    else if (/aður$/.test(out) && has('pl')) out = out.replace(/aður$/, parts.includes('f') ? 'aðar' : 'aðir');
  } else if (has('prp')) out = stem + 'andi';
  else if (has('imp')) out = stem;
  else if (has('pret')) {
    if (irr) out = irr[1];
    else if (/aði$|uðu$/.test(onForm)) out = stem + 'aði';
    else if (/ti$|tu$/.test(onForm)) out = stem + 'ti';
    else out = stem + 'di';
    if (/\b[123]pl\b|\bpl\b/.test(parts.join(' ').replace(/\./g, ' '))) out = PRET_PL[word] ?? out.replace(/i$/, 'u');
  } else if (has('konj')) out = stem + 'i';
  else if (/pl/.test(parts.join('.'))) out = word;
  else if (has('1sg')) out = PRETPRES.has(word) ? irr[0] : stem + 'i';
  else out = irr?.[0] ?? (/ar$/.test(onForm) ? stem + 'ar' : /ir$/.test(onForm) ? stem + 'ir' : stem + 'ur');
  if (has('mp')) out = /st$/.test(out) ? out : out.replace(/ur$|ar$|ir$|i$/, m => (m === 'ur' ? '' : m)) + 'st';
  if (has('neg')) out += '-ikki';
  return out;
}

function noun(word, parts, onForm) {
  const has = p => parts.includes(p);
  let out = word;
  if (has('pl')) {
    if (PLURAL[word]) out = PLURAL[word];
    else if (parts.includes('n') || /(ar|ir)$/.test(word)) out = word; // neutrum oförändrat; ordlistan ger ibland redan plural (durar)
    else if (/ur$/.test(word)) out = stemOf(word) + (/ir$/.test(onForm) ? 'ir' : 'ar');
    else if (/a$/.test(word)) out = stemOf(word) + 'ur';
    else if (/i$/.test(word)) out = stemOf(word) + 'ar';
    else out = word + (/ar$/.test(onForm) ? 'ar' : 'ir');
  }
  if (has('gen') && !has('pl')) out = GEN[word] ?? (parts.includes('f') ? (/a$/.test(word) ? stemOf(word) + 'u' : word + 'ar') : /ur$/.test(word) ? stemOf(word) + 's' : /i$/.test(word) ? stemOf(word) + 'a' : word + 's');
  return out;
}

function adjective(word, parts) {
  const has = p => parts.includes(p);
  const stem = stemOf(word);
  if (has('komp')) return COMPARE[word]?.[0] ?? stem + 'ari';
  if (has('sup')) return COMPARE[word]?.[1] ?? stem + 'astur';
  if (!/ur$/.test(word)) return word;
  if (has('sv')) return stem + (parts.includes('m') && !has('pl') ? 'i' : 'a');
  if (has('pl')) return stem + (parts.includes('n') ? '' : parts.includes('f') ? 'ar' : 'ir');
  if (parts.includes('n')) return /ð$/.test(stem) ? stem.slice(0, -1) + 'tt' : stem + 't';
  if (parts.includes('f')) return stem;
  return word;
}

// Personliga pronomen: [nominativ, ackusativ, dativ, genitiv]
const PRONOUNS = {
  eg: ['eg', 'meg', 'mær', 'mín'], tú: ['tú', 'teg', 'tær', 'tín'], hann: ['hann', 'hann', 'honum', 'hansara'], hon: ['hon', 'hana', 'henni', 'hennara'],
  seg: ['seg', 'seg', 'sær', 'sín'], vær: ['vær', 'okkum', 'okkum', 'okkara'], tað: ['tað', 'tað', 'tí', 'tess'],
};
function pronoun(word, parts) {
  const p = PRONOUNS[word];
  if (!p) return word;
  if (parts.includes('gen')) return p[3];
  if (parts.includes('dat')) return p[2];
  if (parts.includes('ack')) return p[1];
  return p[0];
}

export const inflectFaroese = inflector({ v: (w, p, c) => verb(w, p, c.form), n: (w, p, c) => noun(w, p, c.form), a: adjective, pron: pronoun });
