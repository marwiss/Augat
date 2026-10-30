// Fornisländsk böjning: hela böjningstabeller för substantiv (även egennamn), adjektiv och verb, bildade
// ur uppslagsordet, genus och Zoëgas grammatiska uppgifter (t.ex. "(-s, -ar), m." eller
// "(geng; gekk, gengum; genginn), v.") efter de regelbundna mönstren i fornisländsk grammatik.
// Former som är belagda i texterna går alltid före de bildade och märks som belagda. Ord vars böjning
// inte kan bildas (pronomen, räkneord, oregelbundna ord utan uppgifter) får en tabell med bara de
// belagda formerna. Används av derive.mjs (tabellerna inflection och inflection_form).
//
// Tabellernas form följer paradigm/paradigm_form: substantiv rad sg/pl, adjektiv och pronomen rad
// sg.m … pl.n, personliga pronomen rad sg/du/pl, verb rad pres/pret (presens och preteritum indikativ);
// kolumnen är kasus (nom, ack, dat, gen) eller person (1sg … 3pl).

export const CASES = ['nom', 'ack', 'dat', 'gen'];
export const PERSONS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'];
const LONG = /[áéíóúýæœøǿ]|au|ei|ey$/;

// u-omljud (a → ö i sista stavelsen med a): armr → örmum, barn → börn, gjaf- → gjöf.
const uUml = s => s.replace(/a(?![uú])([^aáeéiíoóuúyýæœöøǫ]*)$/, 'ö$1');
// Stammen ur en u-omljudd nominativ: gjöf → gjaf-.
const deUml = s => s.replace(/ö([^aáeéiíoóuúyýæœöøǫ]*)$/, 'a$1');

// --- Zoëgas grammatiska uppgifter -------------------------------------------------

// Delen av Zoëgas artikel som gäller ordklassen: { head: 'innehållet i parentesen', letter: 'm'|'f'|'n'|'v'|'a' }.
export function zoegaHead(text, pos) {
  if (!text) return null;
  const want = pos === 'v' ? ['v'] : pos === 'a' ? ['a'] : ['m', 'f', 'n'];
  for (const entry of text.split(' ‖ ')) {
    for (const part of entry.split(/(?:^|\s)(?:I{1,3}|IV|V|VI)\)\s/)) {
      const m = part.match(/^\s*(?:\(([^)]*)\),?\s*)?(m|f|n|v|a)\.(?:\s|$)/);
      if (m && want.includes(m[2])) return { head: m[1] ?? '', letter: m[2] };
    }
  }
  return null;
}

// Första alternativet i en uppgift: "-ar and -s" → "-ar", "syni and søni" → "syni".
const first = s => s?.split(/\s+(?:and|or)\s+|,\s*/)[0].trim().replace(/[.;]$/, '');

// Substantivets uppgifter: { genSg, datSg, accSg, nomPl, accPl, datPl, genPl } som former eller suffix ('-ar').
function nounInfo(head) {
  const out = {};
  if (!head) return out;
  const short = head.match(/^(-\w+),\s*(-\w+)$/); // (-s, -ar)
  if (short) return { genSg: short[1], nomPl: short[2] };
  let num = 'Sg';
  for (const chunk of head.split(/[;,]\s*/)) {
    const c = chunk.replace(/^ace\./, 'acc.'); // tryckfel i digitaliseringen
    if (/^pl\.?\s/.test(c) || c === 'pl') num = 'Pl';
    const m = c.match(/^(?:pl\.\s*)?(gen|dat|acc|nom)?\.?\s*(?:and\s+\w+\.\s*)?(?:pl\.\s*)?(\S+(?:\s+and\s+\S+)?)$/);
    if (!m) continue;
    const isPl = num === 'Pl' || /\bpl\./.test(c);
    const kase = m[1] ?? (isPl ? 'nom' : null);
    if (!kase) continue;
    const key = { gen: 'gen', dat: 'dat', acc: 'acc', nom: 'nom' }[kase] + (isPl ? 'Pl' : 'Sg');
    out[key] ??= first(m[2]);
  }
  return out;
}

// Verbets uppgifter: { weak: 'að' | '-ta' …, pres1, pret1, pret1pl, pp }.
function verbInfo(head) {
  if (!head) return {};
  if (/^-?að$/.test(head.trim())) return { weak: 'að' };
  const groups = head.split(/;\s*/).map(g => g.split(/,\s*/).map(x => first(x)));
  if (groups[0][0]?.startsWith('-')) return { weak: groups[0][0], pp: groups[0][1] };
  if (groups.length === 1 && groups[0].length >= 2) {
    // (veit, vissa, vitaðr) – presens, preteritum, particip
    const [pres1, pret1, pp] = groups[0];
    return { pres1, pret1, pp };
  }
  const [g1 = [], g2 = [], g3 = []] = groups;
  return { pres1: g1[0], pret1: g2[0], pret1pl: g2[1], pp: g3[0] ?? (groups.length === 2 ? g2[1] : undefined) };
}

const withSuffix = (stem, x) => (x?.startsWith('-') ? stem + x.slice(1) : x);

// --- Substantiv ---------------------------------------------------------------------

function nounForms(hw, gender, info, { singularOnly = false } = {}) {
  const f = {};
  const set = (row, i, form) => form && (f[`${row}|${i}`] = form);
  const sg = forms => forms.forEach((x, i) => set('sg', i, x));
  const pl = forms => !singularOnly && forms.forEach((x, i) => set('pl', i, x));
  let stem;
  if (gender === 'm') {
    if (/[^i]i$/.test(hw) || hw === 'i') {
      stem = hw.slice(0, -1);
      sg([hw, stem + 'a', stem + 'a', stem + 'a']);
      pl([stem + 'ar', stem + 'a', uUml(stem) + 'um', stem + 'a']);
    } else if (/ir$/.test(hw) && (!info.genSg || /is$/.test(info.genSg))) {
      stem = hw.slice(0, -2);
      sg([hw, stem + 'i', stem + 'i', stem + 'is']);
      pl([stem + 'ar', stem + 'a', stem + 'um', stem + 'a']);
    } else {
      // Starka maskuliner: -r (armr), assimilerat -ll/-nn/-ss efter lång vokal (stóll, steinn, áss) eller utan ändelse (karl).
      stem = /[^aeiouyáéíóúýæœøǫö]r$/.test(hw) ? hw.slice(0, -1)
        : /(ll|nn|ss|rr)$/.test(hw) && LONG.test(hw.slice(0, -2)) ? hw.slice(0, -1)
        : hw;
      const iStem = /ir$/.test(info.nomPl ?? '');
      sg([hw, info.accSg ?? stem, withSuffix(stem, info.datSg) ?? (iStem ? stem : stem + 'i'), withSuffix(stem, info.genSg) ?? stem + 's']);
      pl([withSuffix(stem, info.nomPl) ?? stem + 'ar', withSuffix(stem, info.accPl) ?? (iStem ? stem + 'i' : stem + 'a'), withSuffix(stem, info.datPl) ?? uUml(stem) + 'um', withSuffix(stem, info.genPl) ?? stem + 'a']);
    }
  } else if (gender === 'f') {
    if (/a$/.test(hw)) {
      stem = hw.slice(0, -1);
      const u = uUml(stem);
      sg([hw, u + 'u', u + 'u', u + 'u']);
      pl([u + 'ur', u + 'ur', u + 'um', withSuffix(stem, info.genPl) ?? stem + 'na']);
    } else if (/[^aeiouy]i$/.test(hw) && !info.genSg) {
      sg([hw, hw, hw, hw]); // abstrakta på -i (elli, gleði): oböjliga, utan plural
    } else {
      const nom = hw;
      const bare = /[^aeiouyáéíóúýæœøǫö]r$/.test(hw) ? hw.slice(0, -1) : hw; // brúðr → brúð
      stem = info.genSg && !info.genSg.startsWith('-') ? info.genSg.replace(/ar$/, '') : deUml(bare);
      sg([nom, bare, bare, withSuffix(stem, info.genSg) ?? stem + 'ar']);
      pl([withSuffix(stem, info.nomPl) ?? stem + 'ar', withSuffix(stem, info.accPl) ?? withSuffix(stem, info.nomPl) ?? stem + 'ar', withSuffix(stem, info.datPl) ?? uUml(stem) + 'um', withSuffix(stem, info.genPl) ?? stem + 'a']);
    }
  } else if (gender === 'n') {
    if (/a$/.test(hw)) {
      stem = hw.slice(0, -1);
      const u = uUml(stem);
      sg([hw, hw, hw, hw]);
      pl([u + 'u', u + 'u', u + 'um', withSuffix(stem, info.genPl) ?? stem + 'na']);
    } else if (/[^aeiouy]i$/.test(hw)) {
      stem = hw.slice(0, -1);
      const j = /[gk]$/.test(stem) ? 'j' : '';
      sg([hw, hw, hw, hw + 's']);
      pl([hw, hw, stem + j + 'um', stem + j + 'a']);
    } else {
      stem = hw;
      const u = uUml(stem);
      const vowelEnd = /[aeiouyáéíóúýæœøǫö]$/.test(stem);
      sg([hw, hw, vowelEnd ? hw : withSuffix(stem, info.datSg) ?? stem + 'i', withSuffix(stem, info.genSg) ?? stem + 's']);
      pl([withSuffix(stem, info.nomPl) ?? u, withSuffix(stem, info.accPl) ?? withSuffix(stem, info.nomPl) ?? u, withSuffix(stem, info.datPl) ?? (vowelEnd ? stem + 'm' : u + 'um'), withSuffix(stem, info.genPl) ?? (vowelEnd ? stem : stem + 'a')]);
    }
  } else return null;
  return f;
}

// --- Adjektiv (stark böjning) -----------------------------------------------------

function neuter(s) {
  if (/ð$/.test(s)) return LONG.test(s.slice(-2, -1)) ? s.slice(0, -2) + { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y', æ: 'æ', œ: 'œ' }[s.at(-2)] + 'tt' : s.slice(0, -1) + 't';
  if (/[^aeiouyáéíóúýæœ]d$/.test(s)) return s.slice(0, -1) + 't';
  if (/[aeiouyáéíóúýæœ]t$/.test(s)) return s + 't';
  if (/t$/.test(s)) return s;
  if (/[áéíóúýæœ]$/.test(s)) return s + 'tt';
  return s + 't';
}

function adjectiveForms(hw, info) {
  const f = {};
  const put = (num, g, forms) => forms.forEach((x, i) => (f[`${num}.${g}|${i}`] = x));
  // Komparativ (betri, meiri): svag böjning med -i/-a i singular och -i i plural.
  if (/[^aeiouy]ri$|nni$/.test(hw)) {
    const b = hw.slice(0, -1);
    put('sg', 'm', [hw, b + 'a', b + 'a', b + 'a']);
    put('sg', 'f', [hw, hw, hw, hw]);
    put('sg', 'n', [b + 'a', b + 'a', b + 'a', b + 'a']);
    for (const g of ['m', 'f', 'n']) put('pl', g, [hw, hw, uUml(b) + 'um', hw]);
    return f;
  }
  // -inn och -ill (heiðinn, mikill) har synkope och egen ackusativ.
  const inn = hw.match(/^(.+[^aeéo])i(nn|ll)$/);
  if (inn && hw.length > 4) {
    const [, b, c] = inn;
    const k = c[0];
    const sync = b + k; // heiðn-, mikl-
    put('sg', 'm', [hw, b + 'inn', sync + 'um', b + 'i' + k + 's']);
    put('sg', 'f', [b + 'i' + k, sync + 'a', b + 'i' + k + k + 'i', b + 'i' + k + k + 'ar']);
    put('sg', 'n', [b + 'it', b + 'it', sync + 'u', b + 'i' + k + 's']);
    put('pl', 'm', [sync + 'ir', sync + 'a', sync + 'um', b + 'i' + k + k + 'a']);
    put('pl', 'f', [sync + 'ar', sync + 'ar', sync + 'um', b + 'i' + k + k + 'a']);
    put('pl', 'n', [b + 'i' + k, b + 'i' + k, sync + 'um', b + 'i' + k + k + 'a']);
    return f;
  }
  // Stam och r i ändelserna: góðr → góð-; heill → heil- med -li, -lar (assimilation efter lång vokal).
  // Zoëgas femininum och neutrum (fögr, fagrt); jämförelseformer (dýrri, dýrstr) räknas inte.
  let [fNom, nNom] = (info ?? '').split(/[;,]\s*/).map(x => first(x));
  if (!/t$/.test(nNom ?? '') || /^(acc|comp|neut|gen)/.test(fNom ?? '')) fNom = nNom = undefined;
  let s = hw;
  let r = 'r';
  // -r hör till stammen när neutrum slutar på -rt (fagr, fagrt), annars är det nominativändelsen.
  if (/rt$/.test(nNom ?? '') && /[^aeiouyáéíóúýæœø]r$/.test(hw)) (s = hw), (r = ''); // fagri, fagrar
  else if (/[^aeiouyáéíóúýæœø]r$/.test(hw) || /[áéíóúýæœ]r$/.test(hw)) s = hw.slice(0, -1);
  else if (/(ll|nn)$/.test(hw) && LONG.test(hw.slice(0, -2))) (s = hw.slice(0, -1)), (r = hw.at(-1));
  else if (/ss$/.test(hw) && LONG.test(hw.slice(0, -2))) s = hw.slice(0, -1); // ljóss → ljós-
  const u = uUml(s);
  const fem = fNom && !fNom.startsWith('-') ? fNom : u;
  const neut = nNom && !nNom.startsWith('-') ? nNom : neuter(s);
  put('sg', 'm', [hw, /[áéíóúý]$/.test(s) ? s + 'n' : s + 'an', u + 'um', s + 's']);
  put('sg', 'f', [fem, s + 'a', s + r + 'i', s + r + 'ar']);
  put('sg', 'n', [neut, neut, u + 'u', s + 's']);
  put('pl', 'm', [s + 'ir', s + 'a', u + 'um', s + r + 'a']);
  put('pl', 'f', [s + 'ar', s + 'ar', u + 'um', s + r + 'a']);
  put('pl', 'n', [fem, fem, u + 'um', s + r + 'a']);
  return f;
}

// --- Verb -----------------------------------------------------------------------------

const rEnding = w => (/r$/.test(w) ? w + 'r' : /s$/.test(w) ? w + 's' : w + 'r');

function verbForms(hw, info) {
  const f = {};
  const put = (row, forms) => forms.forEach((x, i) => x && (f[`${row}|${i}`] = x));
  const v = /a$/.test(hw) ? hw.slice(0, -1) : hw;
  const plPres = [uUml(v) + 'um', v + 'ið', hw];
  const pretFrom = base => {
    // base = preteritum 1sg (kallaða, mælta, talda): plural med u-omljud (töldum)
    const b = base.replace(/a$/, '');
    const pb = uUml(b).replace(/öð$/, 'uð');
    return [base, b + 'ir', b + 'i', pb + 'um', pb + 'uð', pb + 'u'];
  };
  let pp = info.pp ?? null;
  if (info.weak === 'að') {
    put('pres', [hw, v + 'ar', v + 'ar', ...plPres]);
    put('pret', [v + 'aða', v + 'aðir', v + 'aði', uUml(v) + 'uðum', uUml(v) + 'uðuð', uUml(v) + 'uðu']);
    pp ??= v + 'aðr';
    return { forms: f, weak: true, pp };
  }
  if (info.weak) {
    const suf = info.weak.slice(1); // ta, da, ða
    put('pres', [v + 'i', v + 'ir', v + 'ir', ...plPres]);
    put('pret', pretFrom(v + suf));
    pp = info.pp ? withSuffix(v, info.pp) : v + suf.replace(/a$/, 'r');
    return { forms: f, weak: true, pp };
  }
  if (!info.pres1 && !info.pret1) return null;
  const pres1 = info.pres1 ?? v + 'i';
  put('pres', [pres1, rEnding(pres1), rEnding(pres1), ...plPres]);
  if (info.pret1pl && !/a$/.test(info.pret1)) {
    // Starkt verb: gekk, gengum
    const pl = info.pret1pl.replace(/um$/, '');
    put('pret', [info.pret1, /t$/.test(info.pret1) ? info.pret1 + 'st' : info.pret1 + 't', info.pret1, pl + 'um', pl + 'uð', pl + 'u']);
    return { forms: f, strong: true, pp };
  }
  if (info.pret1) {
    // Svagt preteritum givet som ord (talda, vissa, hafða), ev. med pluralen (höfðum).
    const forms = pretFrom(info.pret1);
    if (info.pret1pl) {
      const pl = info.pret1pl.replace(/um$/, '');
      forms.splice(3, 3, pl + 'um', pl + 'uð', pl + 'u');
    }
    put('pret', forms);
  }
  return { forms: f, weak: true, pp };
}

// --- Belagda former -------------------------------------------------------------------

// Cellen för en böjningskod: 'm.sg.dat' → { kind: 'noun', key: 'sg|2' } o.s.v. (null = visas inte i tabellen).
export function cellOf(pos, morph) {
  if (!morph) return null;
  const p = morph.split('.');
  if (pos === 'v') {
    if (p[0] === 'pp' && p.slice(1).join('.') === 'm.sg.nom') return { key: 'pp' };
    if ((p[0] === 'pres' || p[0] === 'pret') && p[1] === 'ind' && p.length === 3) return { key: `${p[0]}|${PERSONS.indexOf(p[2])}` };
    return null;
  }
  const pers = morph.match(/^([123])(sg|du|pl)\.(nom|ack|dat|gen)$/);
  if (pers) return { kind: 'person', key: `${pers[2]}|${CASES.indexOf(pers[3])}`, person: pers[1] };
  const m = morph.match(/^([mfn])\.(sg|pl)\.(nom|ack|dat|gen)(?:\.(st))?$/);
  if (!m) return null;
  if (pos === 'n' || pos === 'pn') return { kind: 'noun', key: `${m[2]}|${CASES.indexOf(m[3])}`, gender: m[1] };
  return { kind: 'gendered', key: `${m[2]}.${m[1]}|${CASES.indexOf(m[3])}` };
}

// Hela böjningen för ett uppslagsord, eller null. attested: [{ morph, form }] ur texterna;
// base: handskrivet böjningsmönster som { kind, forms } (tabellen paradigm), om det finns.
export function inflectLemma({ headword, pos, zoega, attested = [], base = null }) {
  const cells = attested.map(a => ({ ...a, cell: cellOf(pos, a.morph) })).filter(a => a.cell);
  const genders = cells.map(a => a.cell.gender).filter(Boolean);
  const gender = genders.length ? mostCommon(genders) : null;
  const z = zoegaHead(zoega, pos);
  let out = null;
  if (base) out = { kind: base.kind, gender: base.gender ?? null, forms: { ...base.forms }, pp: base.pp ?? null, basis: 'mönster' };
  else if (pos === 'n' || pos === 'pn') {
    // Genus ur texterna, annars ur Zoëga, annars efter ändelsen (-r m., -a f., annars n.).
    const g = gender ?? (z && ['m', 'f', 'n'].includes(z.letter) ? z.letter : /(r|ll|nn)$/.test(headword) ? 'm' : /[ai]$/.test(headword) ? 'f' : 'n');
    const forms = g && nounForms(headword, g, nounInfo(z?.head), { singularOnly: pos === 'pn' });
    if (forms) out = { kind: 'noun', gender: g, forms, basis: z ? 'zoega' : 'regel' };
  } else if (pos === 'num' && /[^u]i$/.test(headword)) {
    // Ordningstal (þriði, fjórði): svag adjektivböjning.
    const b = headword.slice(0, -1);
    const forms = {};
    const put = (row, xs) => xs.forEach((x, i) => (forms[`${row}|${i}`] = x));
    put('sg.m', [headword, b + 'a', b + 'a', b + 'a']);
    put('sg.f', [b + 'a', uUml(b) + 'u', uUml(b) + 'u', uUml(b) + 'u']);
    put('sg.n', [b + 'a', b + 'a', b + 'a', b + 'a']);
    for (const g of ['m', 'f', 'n']) put(`pl.${g}`, [uUml(b) + 'u', uUml(b) + 'u', uUml(b) + 'um', uUml(b) + 'u']);
    out = { kind: 'gendered', forms, weak: true, basis: 'regel' };
  } else if (pos === 'a' || (pos === 'pron' && /[^ae]r$|rr$/.test(headword))) {
    out = { kind: 'gendered', forms: adjectiveForms(headword, z?.head), strong: true, basis: z ? 'zoega' : 'regel' };
  } else if (pos === 'v') {
    // Mediopassiva uppslagsord (eignast): grundverbets former med -sk (1sg -umk).
    const mp = headword.match(/^(.+a)st$/);
    const info = verbInfo(z?.head);
    const known = info.weak || info.pres1 || info.pret1;
    // Utan uppgifter: svagt verb av första klassen (-aða), den vanligaste typen.
    const r = verbForms(mp ? mp[1] : headword, known ? info : { weak: 'að' });
    if (r && mp) for (const k of Object.keys(r.forms)) r.forms[k] = k.endsWith('|0') ? r.forms[k].replace(/[ai]?$/, 'umk') : r.forms[k].replace(/r?$/, 'sk');
    if (r) out = { kind: 'verb', forms: r.forms, weak: !!r.weak, strong: !!r.strong, pp: mp ? null : r.pp, basis: known && z ? 'zoega' : 'regel' };
  }
  // Belagda former ersätter de bildade; saknas en tabell byggs den av de belagda formerna.
  if (!out && cells.length) {
    const kind = pos === 'v' ? 'verb' : cells.some(c => c.cell.kind === 'person') ? 'person' : cells[0].cell.kind;
    out = { kind, gender, forms: {}, basis: 'belagd' };
  }
  if (!out) return null;
  out.attested = new Set();
  for (const a of cells) {
    if (a.cell.kind && out.kind !== 'verb' && a.cell.kind !== out.kind) continue;
    if (a.cell.key === 'pp') {
      out.pp = a.form.toLowerCase();
      out.attested.add('pp');
      continue;
    }
    out.forms[a.cell.key] = pos === 'pn' ? a.form : a.form.toLowerCase();
    out.attested.add(a.cell.key);
  }
  return out;
}

function mostCommon(xs) {
  const n = new Map();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0][0];
}
