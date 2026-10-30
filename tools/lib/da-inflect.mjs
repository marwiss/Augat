// Böjer ett danskt släktord efter den fornisländska ordformens morfologiska analys, för lagret
import { inflector } from './inflect-common.mjs';
// "Danska – ord för ord, etymologiskt". Samma principer som sv-inflect.mjs: enkla regler för vanliga
// mönster och en tabell för oregelbundna ord. Kasus utom genitiv och bestämd form återges inte.

// Verb: [presens, preteritum, perfekt particip]
const VERBS = {
  være: ['er', 'var', 'været'], have: ['har', 'havde', 'haft'], vide: ['ved', 'vidste', 'vidst'], skulle: ['skal', 'skulle', 'skullet'],
  måtte: ['må', 'måtte', 'måttet'], kunne: ['kan', 'kunne', 'kunnet'], ville: ['vil', 'ville', 'villet'], gøre: ['gør', 'gjorde', 'gjort'],
  se: ['ser', 'så', 'set'], få: ['får', 'fik', 'fået'], gå: ['går', 'gik', 'gået'], komme: ['kommer', 'kom', 'kommet'],
  sidde: ['sidder', 'sad', 'siddet'], bære: ['bærer', 'bar', 'båret'], give: ['giver', 'gav', 'givet'], tage: ['tager', 'tog', 'taget'],
  lade: ['lader', 'lod', 'ladet'], finde: ['finder', 'fandt', 'fundet'], drikke: ['drikker', 'drak', 'drukket'], dø: ['dør', 'døde', 'død'],
  bo: ['bor', 'boede', 'boet'], ligge: ['ligger', 'lå', 'ligget'], stande: ['står', 'stod', 'stået'], stå: ['står', 'stod', 'stået'],
  tie: ['tier', 'tav', 'tiet'], bie: ['bier', 'biede', 'biet'], æde: ['æder', 'åd', 'ædt'], sove: ['sover', 'sov', 'sovet'],
  vorde: ['vorder', 'vart', 'vorden'], tykkes: ['tykkes', 'tyktes', 'tykkedes'], synes: ['synes', 'syntes', 'syntes'], sige: ['siger', 'sagde', 'sagt'], kvæde: ['kvæder', 'kvad', 'kvædet'], hedde: ['hedder', 'hed', 'heddet'],
  bede: ['beder', 'bad', 'bedt'], falde: ['falder', 'faldt', 'faldet'], hænge: ['hænger', 'hang', 'hængt'], le: ['ler', 'lo', 'leet'],
  hugge: ['hugger', 'hug', 'hugget'], ride: ['rider', 'red', 'redet'], bide: ['bider', 'bed', 'bidt'], nyde: ['nyder', 'nød', 'nydt'],
  flyve: ['flyver', 'fløj', 'fløjet'], skyde: ['skyder', 'skød', 'skudt'], vinde: ['vinder', 'vandt', 'vundet'], brænde: ['brænder', 'brændte', 'brændt'],
  tro: ['tror', 'troede', 'troet'], fare: ['farer', 'for', 'faret'], stjæle: ['stjæler', 'stjal', 'stjålet'], vokse: ['vokser', 'voksede', 'vokset'],
  byde: ['byder', 'bød', 'budt'], bryde: ['bryder', 'brød', 'brudt'], nemme: ['nemmer', 'nemmede', 'nemmet'], spørge: ['spørger', 'spurgte', 'spurgt'],
  leve: ['lever', 'levede', 'levet'], holde: ['holder', 'holdt', 'holdt'], gale: ['galer', 'gol', 'galet'], tåle: ['tåler', 'tålte', 'tålt'],
  skue: ['skuer', 'skuede', 'skuet'], læse: ['læser', 'læste', 'læst'], møde: ['møder', 'mødte', 'mødt'], lægge: ['lægger', 'lagde', 'lagt'],
  sælge: ['sælger', 'solgte', 'solgt'], vælge: ['vælger', 'valgte', 'valgt'], følge: ['følger', 'fulgte', 'fulgt'], tælle: ['tæller', 'talte', 'talt'],
  gælde: ['gælder', 'gjaldt', 'gældt'], kende: ['kender', 'kendte', 'kendt'], sende: ['sender', 'sendte', 'sendt'], hente: ['henter', 'hentede', 'hentet'],
  ganges: ['ganges', 'gangedes', 'ganget'], gange: ['ganger', 'gik', 'gået'], skride: ['skrider', 'skred', 'skredet'], briste: ['brister', 'brast', 'bristet'],
  træde: ['træder', 'trådte', 'trådt'], vrage: ['vrager', 'vragede', 'vraget'], sprætte: ['sprætter', 'sprættede', 'sprættet'], vade: ['vader', 'vadede', 'vadet'],
  rende: ['render', 'rendte', 'rendt'], øse: ['øser', 'øste', 'øst'], riste: ['rister', 'ristede', 'ristet'], gø: ['gør', 'gøede', 'gøet'],
  sno: ['snor', 'snoede', 'snoet'], ro: ['ror', 'roede', 'roet'], age: ['ager', 'agede', 'aget'], kyse: ['kyser', 'kyste', 'kyst'],
};

// Substantiv med oregelbunden eller oförändrad plural.
const PLURAL = {
  mand: 'mænd', øje: 'øjne', øre: 'ører', fod: 'fødder', hånd: 'hænder', nat: 'nætter', ko: 'køer', stad: 'stæder', søn: 'sønner',
  fader: 'fædre', broder: 'brødre', moder: 'mødre', datter: 'døtre', bog: 'bøger', tand: 'tænder', rod: 'rødder', bonde: 'bønder',
  fæ: 'fæ', gæst: 'gæster', ven: 'venner', frænde: 'frænder', uven: 'uvenner', fjende: 'fjender', gård: 'gårde', hjerte: 'hjerter',
  barn: 'børn', gat: 'gatter', ord: 'ord', våben: 'våben', lig: 'lig', ting: 'ting', bryst: 'bryster', år: 'år', hoved: 'hoveder', træ: 'træer',
  får: 'får', dyr: 'dyr', svin: 'svin', sko: 'sko', ske: 'skeer', gås: 'gæs', kone: 'koner', mø: 'møer', ø: 'øer',
};

// Adjektiv: [komparativ, superlativ]
const COMPARE = {
  god: ['bedre', 'bedst'], ond: ['værre', 'værst'], ille: ['værre', 'værst'], megen: ['mere', 'mest'], liden: ['mindre', 'mindst'],
  lille: ['mindre', 'mindst'], gammel: ['ældre', 'ældst'], stor: ['større', 'størst'], lang: ['længere', 'længst'], ung: ['yngre', 'yngst'],
  få: ['færre', 'færrest'], fager: ['fagrere', 'fagrest'], høj: ['højere', 'højest'], tryg: ['trygere', 'trygest'], mange: ['flere', 'flest'],
};

// Adjektiv med kort vokal som dubblar slutkonsonanten i böjd form (al – alle, tam – tamme).
const DOUBLE = new Set(['al', 'tam', 'grim', 'ram', 'skam', 'sval', 'glat', 'let', 'tyk', 'tom', 'from', 'tryg', 'gram', 'snild', 'stum']);

const UMLAUT = /[yæøœe]/;

// Svag konjugation: -ja-verb och verb med omljudd stamvokal böjs i regel som danska -te-verb
// (kende – kendte), övriga som -ede-verb (skue – skuede).
const weakConj = onLemma => (/ja$/.test(onLemma) || UMLAUT.test(onLemma.replace(/a$/, '')) ? 2 : 1);

// Konjunktiv: ålderdomliga former (vorde, være) där sådana finns; annars infinitiv.
const SUBJ = { være: 'være', have: 'have', skulle: 'skulle', kunne: 'kunne', ville: 'ville' };

function verb(word, parts, onLemma) {
  const has = p => parts.includes(p);
  const irr = VERBS[word];
  const conj = weakConj(onLemma);
  const stem = word.endsWith('e') ? word.slice(0, -1) : word;
  const voiceless = /[kpstx]$/.test(stem);
  let out;
  if (has('inf')) out = word;
  else if (has('pp')) {
    // Danskan skiljer inte supinum från adjektiviskt particip i grundformen (givet, kendt).
    out = irr?.[2] ?? (conj === 2 || voiceless ? stem + 't' : stem + 'et');
  } else if (has('prp')) out = (word.endsWith('e') ? word : word + 'e') + 'nde';
  else if (has('imp')) out = stem.replace(/(.)\1$/, '$1') || word;
  else if (has('pret')) out = irr?.[1] ?? (conj === 2 || voiceless ? stem + 'te' : stem + 'ede');
  else if (has('konj')) out = SUBJ[word] ?? word;
  else out = irr?.[0] ?? (/[aeiouyæøå]$/.test(word) && !word.endsWith('e') ? word + 'r' : stem + 'er');
  if (has('mp')) out = out.endsWith('s') ? out : out.replace(/r$/, '') + 's';
  if (has('neg')) out += '-ej';
  return out;
}

function noun(word, parts) {
  const has = p => parts.includes(p);
  let out = word;
  if (has('pl')) {
    if (PLURAL[word]) out = PLURAL[word];
    else if (/ende$/.test(word)) out = word; // givende – givende
    else if (/e$/.test(word)) out = word + 'r';
    else if (parts.includes('n')) out = word;
    else out = word + 'e';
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
  jeg: ['jeg', 'mig', 'min'], du: ['du', 'dig', 'din'], han: ['han', 'ham', 'hans'], hun: ['hun', 'hende', 'hendes'],
  sig: ['sig', 'sig', 'sin'], vi: ['vi', 'os', 'vor'], det: ['det', 'det', 'dets'], de: ['de', 'dem', 'deres'],
};
function pronoun(word, parts) {
  const p = PRONOUNS[word];
  if (!p) return word;
  if (parts.includes('gen')) return p[2];
  if (parts.includes('ack') || parts.includes('dat')) return p[1];
  return p[0];
}

export const inflectDanish = inflector({ v: (w, p, c) => verb(w, p, c.lemma), n: noun, a: adjective, pron: pronoun });
