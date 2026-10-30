// Böjer ett engelskt släktord efter den fornisländska ordformens morfologiska analys, för lagret
import { inflector } from './inflect-common.mjs';
// "Engelska – ord för ord, etymologiskt". Engelskan har förlorat det mesta av böjningen; här återges
// tempus, numerus, genitiv och komparation. Ålderdomliga former där släktordet självt är ålderdomligt.

// Verb: [presens 3 sg, preteritum, perfekt particip]
const VERBS = {
  were: ['is', 'was', 'been'], have: ['has', 'had', 'had'], wit: ['wot', 'wist', 'wist'], shall: ['shall', 'should', 'should'],
  may: ['may', 'might', 'might'], can: ['can', 'could', 'could'], will: ['will', 'would', 'would'], mun: ['mun', 'mun', 'mun'],
  come: ['comes', 'came', 'come'], sit: ['sits', 'sat', 'sat'], bear: ['bears', 'bore', 'borne'], give: ['gives', 'gave', 'given'],
  take: ['takes', 'took', 'taken'], let: ['lets', 'let', 'let'], find: ['finds', 'found', 'found'], drink: ['drinks', 'drank', 'drunk'],
  die: ['dies', 'died', 'died'], lie: ['lies', 'lay', 'lain'], stand: ['stands', 'stood', 'stood'], eat: ['eats', 'ate', 'eaten'],
  worth: ['worths', 'worth', 'worth'], say: ['says', 'said', 'said'], quoth: ['quoth', 'quoth', 'quoth'], hight: ['hight', 'hight', 'hight'],
  bid: ['bids', 'bade', 'bidden'], fall: ['falls', 'fell', 'fallen'], hang: ['hangs', 'hung', 'hung'], laugh: ['laughs', 'laughed', 'laughed'],
  hew: ['hews', 'hewed', 'hewn'], ride: ['rides', 'rode', 'ridden'], bite: ['bites', 'bit', 'bitten'], fly: ['flies', 'flew', 'flown'],
  shoot: ['shoots', 'shot', 'shot'], win: ['wins', 'won', 'won'], burn: ['burns', 'burnt', 'burnt'], trow: ['trows', 'trowed', 'trowed'],
  fare: ['fares', 'fared', 'fared'], steal: ['steals', 'stole', 'stolen'], wax: ['waxes', 'waxed', 'waxen'], break: ['breaks', 'broke', 'broken'],
  nim: ['nims', 'nam', 'nome'], spur: ['spurs', 'spurred', 'spurred'], live: ['lives', 'lived', 'lived'], hold: ['holds', 'held', 'held'],
  yell: ['yells', 'yelled', 'yelled'], thole: ['tholes', 'tholed', 'tholed'], show: ['shows', 'showed', 'shown'], meet: ['meets', 'met', 'met'],
  lay: ['lays', 'laid', 'laid'], choose: ['chooses', 'chose', 'chosen'], follow: ['follows', 'followed', 'followed'], tell: ['tells', 'told', 'told'],
  yield: ['yields', 'yielded', 'yielded'], ken: ['kens', 'kenned', 'kenned'], send: ['sends', 'sent', 'sent'], seek: ['seeks', 'sought', 'sought'],
  burst: ['bursts', 'burst', 'burst'], tread: ['treads', 'trod', 'trodden'], run: ['runs', 'ran', 'run'], see: ['sees', 'saw', 'seen'],
  get: ['gets', 'got', 'gotten'], gang: ['gangs', 'gaed', 'gane'], bide: ['bides', 'bode', 'bidden'], think: ['thinks', 'thought', 'thought'],
  wake: ['wakes', 'woke', 'woken'], dwell: ['dwells', 'dwelt', 'dwelt'], fang: ['fangs', 'fang', 'fangen'], deem: ['deems', 'deemed', 'deemed'],
  hear: ['hears', 'heard', 'heard'], tide: ['tides', 'tid', 'tid'], greet: ['greets', 'grat', 'grutten'], wreak: ['wreaks', 'wroke', 'wroken'],
  rise: ['rises', 'rose', 'risen'], weigh: ['weighs', 'weighed', 'weighed'], thig: ['thigs', 'thigged', 'thigged'], bow: ['bows', 'bowed', 'bowed'],
  owe: ['owes', 'ought', 'owed'], wade: ['wades', 'wode', 'waded'], dow: ['dows', 'dought', 'dought'], frain: ['frains', 'frained', 'frained'],
  note: ['notes', 'noted', 'noted'], hent: ['hents', 'hent', 'hent'], warp: ['warps', 'warped', 'warped'], slake: ['slakes', 'slaked', 'slaked'],
};

// Substantiv med oregelbunden plural.
const PLURAL = {
  man: 'men', foot: 'feet', tooth: 'teeth', goose: 'geese', mouse: 'mice', child: 'children', ox: 'oxen', cow: 'kine',
  bairn: 'bairns', sheep: 'sheep', deer: 'deer', swine: 'swine', fowl: 'fowl', folk: 'folk', thing: 'things', night: 'nights',
  brother: 'brethren', eye: 'eyen', shoe: 'shoon', wife: 'wives', thief: 'thieves', wolf: 'wolves', calf: 'calves', loaf: 'loaves',
  half: 'halves', life: 'lives', staff: 'staves', elf: 'elves', dwarf: 'dwarves', knee: 'knees', unfriend: 'unfriends',
};

// Adjektiv: [komparativ, superlativ]
const COMPARE = {
  good: ['better', 'best'], ill: ['worse', 'worst'], mickle: ['more', 'most'], little: ['less', 'least'], old: ['elder', 'eldest'],
  far: ['further', 'furthest'], many: ['more', 'most'], few: ['fewer', 'fewest'], fair: ['fairer', 'fairest'], high: ['higher', 'highest'],
};

// Presens utom 3 sg där formen skiljer sig från infinitiven (I wot).
const PRESENT = { wit: 'wot' };

function verb(word, parts) {
  const has = p => parts.includes(p);
  const irr = VERBS[word];
  const stem = word.replace(/e$/, '');
  let out;
  if (has('inf') || has('imp') || has('konj')) out = word;
  else if (has('pp')) out = irr?.[2] ?? stem + 'ed';
  else if (has('prp')) out = stem + 'ing';
  else if (has('pret')) out = irr?.[1] ?? stem + 'ed';
  else if (has('3sg')) out = irr?.[0] ?? (/(s|sh|ch|x|o)$/.test(word) ? word + 'es' : word + 's');
  else out = word === 'were' ? (has('1sg') ? 'am' : 'are') : PRESENT[word] ?? word;
  if (has('neg')) out += '-not';
  return out;
}

function noun(word, parts) {
  const has = p => parts.includes(p);
  let out = word;
  if (has('pl')) out = PLURAL[word] ?? (/(s|sh|ch|x)$/.test(word) ? word + 'es' : /[^aeiou]y$/.test(word) ? word.slice(0, -1) + 'ies' : word + 's');
  if (has('gen')) out += /s$/.test(out) ? '’' : '’s';
  return out;
}

function adjective(word, parts) {
  if (parts.includes('komp')) return COMPARE[word]?.[0] ?? (word.length > 6 ? `more-${word}` : word.replace(/e$/, '') + 'er');
  if (parts.includes('sup')) return COMPARE[word]?.[1] ?? (word.length > 6 ? `most-${word}` : word.replace(/e$/, '') + 'est');
  return word;
}

// Personliga pronomen: [nominativ, ackusativ/dativ, genitiv]
const PRONOUNS = {
  I: ['I', 'me', 'my'], thou: ['thou', 'thee', 'thy'], he: ['he', 'him', 'his'], she: ['she', 'her', 'her'],
  we: ['we', 'us', 'our'], it: ['it', 'it', 'its'], they: ['they', 'them', 'their'],
};
function pronoun(word, parts) {
  const p = PRONOUNS[word];
  if (!p) return word;
  if (parts.includes('gen')) return p[2];
  if (parts.includes('ack') || parts.includes('dat')) return p[1];
  return p[0];
}

export const inflectEnglish = inflector({ v: verb, n: noun, a: adjective, pron: pronoun });
