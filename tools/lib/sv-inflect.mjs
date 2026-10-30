// Böjer ett svenskt släktord efter den fornisländska ordformens morfologiska analys, för lagret
import { inflector } from './inflect-common.mjs';
// "Svenska – ord för ord, etymologiskt". Enkla regler för vanliga mönster och en tabell för
// oregelbundna ord. Ålderdomliga former används där de ligger närmare fornspråket (gånge, giver).
// Kasus utom genitiv och bestämd form återges inte.

// Verb: [presens, preteritum, perfekt particip]
const VERBS = {
  vara: ['är', 'var', 'varit'], hava: ['har', 'hade', 'haft'], ha: ['har', 'hade', 'haft'], veta: ['vet', 'visste', 'vetat'],
  skola: ['skall', 'skulle', 'skolat'], må: ['må', 'måtte', 'mått'], kunna: ['kan', 'kunde', 'kunnat'], vilja: ['vill', 'ville', 'velat'],
  göra: ['gör', 'gjorde', 'gjort'], se: ['ser', 'såg', 'sett'], få: ['får', 'fick', 'fått'], gånga: ['gånger', 'gick', 'gången'],
  komma: ['kommer', 'kom', 'kommit'], sitta: ['sitter', 'satt', 'suttit'], bära: ['bär', 'bar', 'burit'], giva: ['giver', 'gav', 'givit'],
  taga: ['tager', 'tog', 'tagit'], låta: ['låter', 'lät', 'låtit'], finna: ['finner', 'fann', 'funnit'], dricka: ['dricker', 'drack', 'druckit'],
  dö: ['dör', 'dog', 'dött'], bo: ['bor', 'bodde', 'bott'], ligga: ['ligger', 'låg', 'legat'], stånda: ['står', 'stod', 'stått'],
  tiga: ['tiger', 'teg', 'tegat'], bida: ['bider', 'bed', 'bidit'], äta: ['äter', 'åt', 'ätit'], sova: ['sover', 'sov', 'sovit'],
  varda: ['varder', 'vart', 'vordit'], säga: ['säger', 'sade', 'sagt'], kväda: ['kväder', 'kvad', 'kvädit'], heta: ['heter', 'hette', 'hetat'],
  bedja: ['beder', 'bad', 'bett'], falla: ['faller', 'föll', 'fallit'], hänga: ['hänger', 'hängde', 'hängt'], le: ['ler', 'log', 'lett'],
  tigga: ['tigger', 'tiggde', 'tiggt'], hugga: ['hugger', 'högg', 'huggit'], rida: ['rider', 'red', 'ridit'], bita: ['biter', 'bet', 'bitit'],
  njuta: ['njuter', 'njöt', 'njutit'], flyga: ['flyger', 'flög', 'flugit'], skjuta: ['skjuter', 'sköt', 'skjutit'], vinna: ['vinner', 'vann', 'vunnit'],
  brinna: ['brinner', 'brann', 'brunnit'], tro: ['tror', 'trodde', 'trott'], fara: ['far', 'for', 'farit'], gitta: ['gitter', 'gat', 'gittat'],
  stjäla: ['stjäl', 'stal', 'stulit'], växa: ['växer', 'växte', 'vuxit'], bjuda: ['bjuder', 'bjöd', 'bjudit'], bryta: ['bryter', 'bröt', 'brutit'],
  rista: ['ristar', 'ristade', 'ristat'], nimma: ['nimmer', 'nam', 'numnit'], spörja: ['spörjer', 'sporde', 'spord'], leva: ['lever', 'levde', 'levat'],
  hålla: ['håller', 'höll', 'hållit'], gala: ['galer', 'gol', 'galit'], tåla: ['tål', 'tålde', 'tålt'], skåda: ['skådar', 'skådade', 'skådat'],
  läsa: ['läser', 'läste', 'läst'], hitta: ['hittar', 'hittade', 'hittat'], möta: ['möter', 'mötte', 'mött'], lägga: ['lägger', 'lade', 'lagt'],
  sälja: ['säljer', 'sålde', 'sålt'], välja: ['väljer', 'valde', 'valt'], följa: ['följer', 'följde', 'följt'], tälja: ['täljer', 'talde', 'talt'],
};

// Substantiv med oregelbunden plural.
const PLURAL = {
  man: 'män', öga: 'ögon', öra: 'öron', fot: 'fötter', hand: 'händer', natt: 'nätter', ko: 'kor', stad: 'städer', son: 'söner',
  fader: 'fäder', broder: 'bröder', moder: 'mödrar', dotter: 'döttrar', bok: 'böcker', tand: 'tänder', rot: 'rötter', bonde: 'bönder',
  fä: 'fän', gäst: 'gäster', vän: 'vänner', frände: 'fränder', ovän: 'ovänner', fiende: 'fiender', gård: 'gårdar', hjärta: 'hjärtan',
  barn: 'barn', ord: 'ord', vapen: 'vapen', lik: 'lik', ting: 'ting', bröst: 'bröst', år: 'år', huvud: 'huvuden',
};

// Adjektiv: [komparativ, superlativ]
const COMPARE = {
  god: ['bättre', 'bäst'], ill: ['värre', 'värst'], mycken: ['mer', 'mest'], liten: ['mindre', 'minst'], gammal: ['äldre', 'äldst'],
  stor: ['större', 'störst'], lång: ['längre', 'längst'], ung: ['yngre', 'yngst'], få: ['färre', 'minst'], fager: ['fagrare', 'fagrast'],
  het: ['hetare', 'hetast'], hög: ['högre', 'högst'], trygg: ['tryggare', 'tryggast'], var: ['varsammare', 'varast'],
};

const UMLAUT = /[yæøöœe]/;

// Första eller andra konjugationen? Fornisländska -ja-verb och verb med omljudd stamvokal böjs
// i regel som svenska andra konjugationen (lyda – lyder), övriga som första (skåda – skådar).
function weakConj(word, onLemma) {
  if (!word.endsWith('a')) return 3;
  return /ja$/.test(onLemma) || UMLAUT.test(onLemma.replace(/a$/, '')) ? 2 : 1;
}

// Supinum (kommit, haft) efter "ha"; adjektiviskt particip (kommen, given) annars.
// Den fornisländska formen avgör: -it/-at/-t är neutrum/supinum, övrigt böjt particip.
const participle = sup => (/it$/.test(sup) ? sup.slice(0, -2) + 'en' : /at$/.test(sup) ? sup.slice(0, -2) + 'ad' : sup);

// Konjunktiv presens: ålderdomliga former (gånge, vare, skulle).
const SUBJ = { vara: 'vare', skola: 'skulle', hava: 'have', må: 'må', kunna: 'kunde', vilja: 'ville', veta: 'vete' };

function verb(word, parts, onLemma, onForm) {
  const has = p => parts.includes(p);
  const irr = VERBS[word];
  const conj = weakConj(word, onLemma);
  const stem = word.endsWith('a') ? word.slice(0, -1) : word;
  const voiceless = /[kpstx]$/.test(stem);
  let out;
  if (has('inf')) out = word;
  else if (has('pp')) {
    const sup = irr?.[2] ?? (conj === 1 ? word + 't' : stem + (voiceless ? 't' : 't'));
    out = /(it|at|t)$/.test(onForm) ? sup : participle(irr?.[2] ?? (conj === 1 ? word + 'd' : stem + 'd'));
  } else if (has('prp')) out = (word.endsWith('a') ? word : word + 'e') + 'nde';
  else if (has('imp')) out = conj === 1 ? word : stem;
  else if (has('pret')) {
    out = irr?.[1] ?? (conj === 1 ? word + 'de' : stem + (voiceless ? 'te' : 'de'));
    if (/[123]pl/.test(parts.join('.')) || has('pl')) out = { var: 'voro', kom: 'kommo', gick: 'gingo', satt: 'sutto', bar: 'buro', for: 'foro' }[out] ?? out;
  } else if (has('konj')) out = SUBJ[word] ?? (word.endsWith('a') ? stem + 'e' : word);
  else out = irr?.[0] ?? (conj === 1 ? word + 'r' : word.endsWith('a') ? stem + (/r$/.test(stem) ? '' : 'er') : word + 'r');
  if (has('mp')) out += 's';
  if (has('neg')) out += '-icke';
  return out;
}

function noun(word, parts) {
  const has = p => parts.includes(p);
  let out = word;
  if (has('pl')) {
    if (PLURAL[word]) out = PLURAL[word];
    else if (/(and|end)e$/.test(word)) out = word; // givande – givande
    else if (/a$/.test(word)) out = word.slice(0, -1) + 'or';
    else if (/e$/.test(word)) out = word.slice(0, -1) + 'ar';
    else if (parts.includes('n')) out = word;
    else out = word + 'ar';
  }
  if (has('gen') && !/s$/.test(out)) out += 's';
  return out;
}

function adjective(word, parts) {
  const has = p => parts.includes(p);
  if (has('komp')) return COMPARE[word]?.[0] ?? word + 'are';
  if (has('sup')) return COMPARE[word]?.[1] ?? word + 'ast';
  if (has('sv') || has('pl')) return /[aeo]$/.test(word) ? word : word + 'a';
  if (has('n')) {
    // Neutrum: god – gott, hård – hårt, liten – litet, annan – annat.
    if (/[aeiouyåäö]d$/.test(word)) return word.slice(0, -1) + 'tt';
    if (/d$/.test(word)) return word.slice(0, -1) + 't';
    if (/(en|an)$/.test(word) && word.length > 3) return word.slice(0, -1) + 't';
    return /t$/.test(word) ? word : word + 't';
  }
  return word;
}

// Personliga pronomen: [nominativ, ackusativ/dativ, genitiv]
const PRONOUNS = {
  jag: ['jag', 'mig', 'min'], du: ['du', 'dig', 'din'], han: ['han', 'honom', 'hans'], hon: ['hon', 'henne', 'hennes'],
  sig: ['sig', 'sig', 'sin'], vi: ['vi', 'oss', 'vår'], det: ['det', 'det', 'dess'],
};
function pronoun(word, parts) {
  const p = PRONOUNS[word];
  if (!p) return word;
  if (parts.includes('gen')) return p[2];
  if (parts.includes('ack') || parts.includes('dat')) return p[1];
  return p[0];
}

export const inflectSwedish = inflector({ v: (w, p, c) => verb(w, p, c.lemma, c.form), n: noun, a: adjective, pron: pronoun });
