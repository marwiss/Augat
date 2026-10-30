// Böjer ett norskt släktord efter den fornisländska ordformens morfologiska analys, för lagret
import { inflector } from './inflect-common.mjs';
// "Norska – ord för ord, etymologiskt". Samma principer som sv-inflect.mjs och da-inflect.mjs.
// Bokmålsformer; nynorska ord (gått, tagal, kverve …) böjs efter samma regler.

// Verb: [presens, preteritum, perfekt particip]
const VERBS = {
  være: ['er', 'var', 'vært'], ha: ['har', 'hadde', 'hatt'], vite: ['vet', 'visste', 'visst'], skulle: ['skal', 'skulle', 'skullet'],
  måtte: ['må', 'måtte', 'måttet'], kunne: ['kan', 'kunne', 'kunnet'], ville: ['vil', 'ville', 'villet'], gjøre: ['gjør', 'gjorde', 'gjort'],
  se: ['ser', 'så', 'sett'], få: ['får', 'fikk', 'fått'], gange: ['ganger', 'gikk', 'gått'], gå: ['går', 'gikk', 'gått'],
  komme: ['kommer', 'kom', 'kommet'], sitte: ['sitter', 'satt', 'sittet'], bære: ['bærer', 'bar', 'båret'], gi: ['gir', 'gav', 'gitt'],
  ta: ['tar', 'tok', 'tatt'], late: ['later', 'lot', 'latt'], finne: ['finner', 'fant', 'funnet'], drikke: ['drikker', 'drakk', 'drukket'],
  dø: ['dør', 'døde', 'dødd'], bo: ['bor', 'bodde', 'bodd'], ligge: ['ligger', 'lå', 'ligget'], stå: ['står', 'stod', 'stått'],
  tie: ['tier', 'tidde', 'tidd'], bie: ['bier', 'bidde', 'bidd'], ete: ['eter', 'åt', 'ett'], sove: ['sover', 'sov', 'sovet'],
  verte: ['verter', 'vart', 'vorte'], si: ['sier', 'sa', 'sagt'], kvede: ['kveder', 'kvad', 'kvedet'], hete: ['heter', 'het', 'hett'],
  be: ['ber', 'bad', 'bedt'], falle: ['faller', 'falt', 'falt'], henge: ['henger', 'hang', 'hengt'], le: ['ler', 'lo', 'ledd'],
  hogge: ['hogger', 'hogg', 'hogd'], ri: ['rir', 'red', 'ridd'], bite: ['biter', 'bet', 'bitt'], nyte: ['nyter', 'nøt', 'nytt'],
  fly: ['flyr', 'fløy', 'fløyet'], skyte: ['skyter', 'skjøt', 'skutt'], vinne: ['vinner', 'vant', 'vunnet'], brenne: ['brenner', 'brant', 'brent'],
  tro: ['tror', 'trodde', 'trodd'], fare: ['farer', 'for', 'fart'], stjele: ['stjeler', 'stjal', 'stjålet'], vokse: ['vokser', 'vokste', 'vokst'],
  by: ['byr', 'bød', 'budt'], bryte: ['bryter', 'brøt', 'brutt'], nemme: ['nemmer', 'nemte', 'nemt'], spørre: ['spør', 'spurte', 'spurt'],
  leve: ['lever', 'levde', 'levd'], holde: ['holder', 'holdt', 'holdt'], gale: ['galer', 'gol', 'galt'], tåle: ['tåler', 'tålte', 'tålt'],
  skode: ['skoder', 'skodde', 'skodd'], lese: ['leser', 'leste', 'lest'], møte: ['møter', 'møtte', 'møtt'], legge: ['legger', 'la', 'lagt'],
  selge: ['selger', 'solgte', 'solgt'], velge: ['velger', 'valgte', 'valgt'], følge: ['følger', 'fulgte', 'fulgt'], telle: ['teller', 'talte', 'talt'],
  gjelde: ['gjelder', 'gjaldt', 'gjeldt'], kjenne: ['kjenner', 'kjente', 'kjent'], sende: ['sender', 'sendte', 'sendt'], hente: ['henter', 'hentet', 'hentet'],
  skride: ['skrider', 'skred', 'skredet'], briste: ['brister', 'brast', 'bristet'], trå: ['trår', 'trådde', 'trådd'], kverve: ['kverver', 'kvarv', 'kvorve'],
  sprette: ['spretter', 'spratt', 'sprettet'], vade: ['vader', 'vadet', 'vadet'], renne: ['renner', 'rant', 'rent'], øse: ['øser', 'øste', 'øst'],
  riste: ['rister', 'ristet', 'ristet'], gjø: ['gjør', 'gjødde', 'gjødd'], snu: ['snur', 'snudde', 'snudd'], ro: ['ror', 'rodde', 'rodd'],
  tykkje: ['tykkjer', 'tykte', 'tykt'], gjete: ['gjeter', 'gat', 'gjete'], dvele: ['dveler', 'dvelte', 'dvelt'], kale: ['kaler', 'kol', 'kale'],
  verpe: ['verper', 'varp', 'verpet'], nige: ['niger', 'neg', 'nege'], slokne: ['slokner', 'sloknet', 'sloknet'], kveike: ['kveiker', 'kveikte', 'kveikt'],
  lyde: ['lyder', 'lydde', 'lydd'], kåre: ['kårer', 'kårte', 'kårt'], vere: ['verer', 'verte', 'vert'],
};

// Substantiv med oregelbunden eller oförändrad plural.
const PLURAL = {
  mann: 'menn', øye: 'øyne', øre: 'ører', fot: 'føtter', hånd: 'hender', natt: 'netter', ku: 'kyr', stad: 'steder', sønn: 'sønner',
  far: 'fedre', bror: 'brødre', mor: 'mødre', datter: 'døtre', bok: 'bøker', tann: 'tenner', rot: 'røtter', bonde: 'bønder',
  fe: 'fe', gjest: 'gjester', venn: 'venner', frende: 'frender', uvenn: 'uvenner', fiende: 'fiender', gard: 'garder', hjerte: 'hjerter',
  barn: 'barn', ord: 'ord', våpen: 'våpen', lik: 'lik', ting: 'ting', bryst: 'bryst', år: 'år', hode: 'hoder', tre: 'trær',
  dyr: 'dyr', svin: 'svin', sko: 'sko', kone: 'koner', møy: 'møyer', geit: 'geiter', gått: 'gåtter', and: 'ender',
};

// Adjektiv: [komparativ, superlativ]
const COMPARE = {
  god: ['bedre', 'best'], ille: ['verre', 'verst'], vond: ['verre', 'verst'], mye: ['mer', 'mest'], liten: ['mindre', 'minst'],
  gammel: ['eldre', 'eldst'], stor: ['større', 'størst'], lang: ['lengre', 'lengst'], ung: ['yngre', 'yngst'], få: ['færre', 'færrest'],
  fager: ['fagrere', 'fagrest'], høy: ['høyere', 'høyest'], trygg: ['tryggere', 'tryggest'], mang: ['flere', 'flest'],
};

// Adjektiv med kort vokal som dubblar slutkonsonanten i böjd form (tam – tamme).
const DOUBLE = new Set(['tam', 'ram', 'grim', 'gram', 'from', 'stum']);

const UMLAUT = /[yæøœe]/;

// Svag konjugation: -ja-verb och verb med omljudd stamvokal böjs i regel som -te/-de-verb
// (kjenne – kjente, leve – levde), övriga som -et-verb (kaste – kastet).
const weakConj = onLemma => (/ja$/.test(onLemma) || UMLAUT.test(onLemma.replace(/a$/, '')) ? 2 : 1);

function verb(word, parts, onLemma) {
  const has = p => parts.includes(p);
  const irr = VERBS[word];
  const conj = weakConj(onLemma);
  const stem = word.endsWith('e') ? word.slice(0, -1) : word;
  const voiceless = /[kpstx]$/.test(stem);
  let out;
  if (has('inf')) out = word;
  else if (has('pp')) out = irr?.[2] ?? (conj === 2 ? stem + (voiceless ? 't' : 'd') : stem + 'et');
  else if (has('prp')) out = (word.endsWith('e') ? word : word + 'e') + 'nde';
  else if (has('imp')) out = stem.replace(/(.)\1$/, '$1') || word;
  else if (has('pret')) out = irr?.[1] ?? (conj === 2 ? stem + (voiceless ? 'te' : 'de') : stem + 'et');
  else if (has('konj')) out = word;
  else out = irr?.[0] ?? (/[aeiouyæøå]$/.test(word) && !word.endsWith('e') ? word + 'r' : stem + 'er');
  if (has('mp')) out = out.endsWith('s') ? out : (has('pret') || has('pp') ? out : word) + 's';
  if (has('neg')) out += '-ikke';
  return out;
}

function noun(word, parts) {
  const has = p => parts.includes(p);
  let out = word;
  if (has('pl')) {
    if (PLURAL[word]) out = PLURAL[word];
    else if (/ende$/.test(word)) out = word;
    else if (/er$/.test(word)) out = word + 'e'; // giver – givere
    else if (/e$/.test(word)) out = word + 'r';
    else if (parts.includes('n') && !/[aeiouyæøå].*[aeiouyæøå]/.test(word)) out = word; // ett ord – flere ord
    else out = word + 'er';
  }
  if (has('gen') && !/s$/.test(out)) out += 's';
  return out;
}

function adjective(word, parts) {
  const has = p => parts.includes(p);
  if (has('komp')) return COMPARE[word]?.[0] ?? word + 'ere';
  if (has('sup')) return COMPARE[word]?.[1] ?? word + 'est';
  if (has('sv') || has('pl')) return /[eiouyæøå]$/.test(word) ? word : (DOUBLE.has(word) ? word + word.at(-1) : word) + 'e';
  if (has('n') && !/[td]$/.test(word)) return word + 't';
  return word;
}

// Personliga pronomen: [nominativ, ackusativ/dativ, genitiv]
const PRONOUNS = {
  jeg: ['jeg', 'meg', 'min'], du: ['du', 'deg', 'din'], han: ['han', 'ham', 'hans'], hun: ['hun', 'henne', 'hennes'],
  seg: ['seg', 'seg', 'sin'], vi: ['vi', 'oss', 'vår'], det: ['det', 'det', 'dets'], de: ['de', 'dem', 'deres'],
};
function pronoun(word, parts) {
  const p = PRONOUNS[word];
  if (!p) return word;
  if (parts.includes('gen')) return p[2];
  if (parts.includes('ack') || parts.includes('dat')) return p[1];
  return p[0];
}

export const inflectNorwegian = inflector({ v: (w, p, c) => verb(w, p, c.lemma), n: noun, a: adjective, pron: pronoun });
