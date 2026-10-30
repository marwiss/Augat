// Historiska nordiska språkformer ur den fornisländska (fornvästnordiska) texten.
//
// Källor (tabellen source i databasen; filerna i sources/):
//   - Wiktionary via kaikki.org (CC BY-SA): fornnordiska uppslagsord med belagda efterföljare på
//     fornsvenska, forndanska och forngutniska, samt urnordiskt/urgermanskt ursprung.
//   - Söderwalls Ordbok öfver svenska medeltids-språket (Språkbanken, CC BY 4.0): kontroll av
//     att de fornsvenska formerna är belagda.
//   - Samnordisk runtextdatabas (Rundata, ODbL/DbCL): parallella normaliseringar av runinskrifter
//     på fornvästnordiska och runsvenska, ord för ord – ger belagda vikingatida böjningsformer.
//
// Där ett ord inte är belagt används kända ljud- och stavningsregler. Varje ord märks med sin
// källa, så att appen kan visa hur stor del av en strof som är belagd och vad som är rekonstruerat.
// Ingen av texterna är historisk – Hávamál är bara bevarad på fornisländska.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { reconstructWord, dropAcute, keepCase } from './reconstruct.mjs';

// Jämförelseform för fornnordisk stavning: ǫ/ô/ø → ö.
const onKey = s => s.normalize('NFC').toLowerCase().replace(/[ǫôø]/g, 'ö');
const isRunic = s => /[ᚠ-᛿]/.test(s);
// Wiktionary markerar vokallängd (ā, ø̄) och valfria bokstäver (fyri(r)); appens normalisering gör inte det.
const plainForm = w => w.replace(/^\*/, '').normalize('NFD').replace(/̄/g, '').normalize('NFC').replace(/[()]/g, '').split(/[,\s]/)[0];

// --- Källor -------------------------------------------------------------------------------

const POS_MAP = { n: 'noun', v: 'verb', a: 'adj', adv: 'adv', pron: 'pron', prep: 'prep', konj: 'conj', num: 'num', pn: 'name' };

export function loadKaikki(file) {
  const by = new Map();
  if (!existsSync(file)) return by;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const e = JSON.parse(line);
    const k = onKey(e.word);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(e);
  }
  return by;
}

// Uppgifter om ett fornnordiskt uppslagsord: efterföljare och urnordiskt/urgermanskt ursprung.
export function kaikkiInfo(kaikki, lemma, pos) {
  const all = kaikki.get(onKey(lemma)) ?? [];
  if (!all.length) return null;
  const same = all.filter(e => e.pos === POS_MAP[pos]);
  const entries = same.length ? same : all;
  const desc = code => {
    for (const e of entries)
      for (const d of e.descendants ?? []) if (d.lang_code === code && d.word && !isRunic(d.word)) return plainForm(d.word);
    return null;
  };
  let pn = null;
  let pgmc = null;
  for (const e of entries)
    for (const t of e.etymology_templates ?? []) {
      if (!['inh', 'der'].includes(t.name)) continue;
      if (t.args?.[2] === 'gmq-pro' && !pn) pn = (t.expansion?.match(/\(\*?([^)]+)\)/)?.[1] ?? t.args[3]).replace(/^\*/, '');
      if (t.args?.[2] === 'gem-pro' && !pgmc) pgmc = String(t.args[3] ?? '').replace(/^\*/, '');
    }
  return { osw: desc('gmq-osw'), oda: desc('gmq-oda'), ogt: desc('gmq-ogt'), pn: pn && !isRunic(pn) ? pn : null, pgmc: pgmc || null };
}

// Söderwalls uppslagsord i jämförelseform (ä/æ, ö/ø, th/dh/þ/ð, gh/g …).
export const oswKey = s =>
  s.normalize('NFC').toLowerCase()
    .replace(/æ/g, 'ä').replace(/ø/g, 'ö')
    .replace(/th|dh|þ|ð/g, 'd').replace(/gh/g, 'g').replace(/w/g, 'v').replace(/q/g, 'k').replace(/j/g, 'i')
    .replace(/(.)\1/g, '$1');

export function loadSoederwall(file) {
  const set = new Set();
  if (!existsSync(file)) return set;
  const xml = readFileSync(file, 'utf8');
  for (const m of xml.matchAll(/<Lemma>[\s\S]*?att="writtenForm" val="([^"]+)"/g)) set.add(oswKey(m[1]));
  return set;
}

// Rundata: ord för ord ur inskrifter där den fornvästnordiska och den runsvenska normaliseringen
// har lika många ord. Bara svenska landskap (inte Gotland, Danmark, Norge eller urnordiska).
const SWEDISH = new Set(['U', 'Sö', 'Ög', 'Vg', 'Sm', 'Öl', 'Nä', 'Vs', 'Bo', 'Gs', 'Hs', 'M', 'J', 'Lp', 'Vr', 'D', 'Hälsingland', 'Ån', 'Me']);
export function loadRundata(dir) {
  const map = new Map(); // fornvästnordisk form -> Map(runsvensk form -> antal)
  const read = f => {
    const p = join(dir, f);
    if (!existsSync(p)) return {};
    return Object.fromEntries(readFileSync(p, 'utf8').replace(/^﻿/, '').split(/\r?\n/)
      .filter(l => l && !l.startsWith('!'))
      .map(l => l.match(/^(\S+ \S+)\s+(.*)$/)).filter(Boolean).map(m => [m[1], m[2]]));
  };
  const F = read('FORNSPR');
  const V = read('FVN');
  const clean = s => s.replace(/§[A-Z]+/g, '').replace(/\{[^}]*\}/g, '').replace(/[$†"[\]()?<>¶^]/g, '').replace(/\/\S+/g, '');
  const tok = s => clean(s).split(/[\s,.;:!]+/).filter(w => w && !w.includes('...') && /\p{L}/u.test(w));
  for (const id of Object.keys(F)) {
    if (!SWEDISH.has(id.split(' ')[0]) || !V[id] || /^U\b/.test(F[id].trim())) continue;
    const a = tok(F[id]);
    const b = tok(V[id]);
    if (a.length !== b.length || !a.length) continue;
    b.forEach((w, i) => {
      if (/^[A-ZÞÆØÅÄÖ]/.test(w)) return; // namn
      const k = onKey(w);
      if (!map.has(k)) map.set(k, new Map());
      const m = map.get(k);
      const v = a[i].toLowerCase();
      m.set(v, (m.get(v) ?? 0) + 1);
    });
  }
  // Minst två belägg och viss likhet, så att felparningar (olika ordföljd) sorteras bort.
  const best = new Map();
  for (const [k, m] of map) {
    const [form, n] = [...m].sort((x, y) => y[1] - x[1])[0];
    if (n >= 2 && sim(k, form) >= 0.5) best.set(k, form);
  }
  return best;
}

// --- Hjälp: byt stam men behåll böjningsändelse -------------------------------------------

const sim = (a, b) => {
  const A = new Set(a);
  let same = 0;
  for (const c of new Set(b)) if (A.has(c)) same++;
  return (2 * same) / (A.size + new Set(b).size || 1);
};

// form: regelform av det böjda ordet; ruleLemma: regelform av uppslagsordet; attested: belagt uppslagsord.
function withAttestedStem(form, ruleLemma, attested) {
  if (!attested || attested === ruleLemma) return form;
  if (form === ruleLemma) return attested;
  // Samma ord i något annan stavning: reglerna sköter böjningen bättre än ett stambyte.
  if (sim(ruleLemma, attested) >= 0.75) return form;
  let p = 0;
  while (p < form.length && p < ruleLemma.length && form[p] === ruleLemma[p]) p++;
  // Böjda former som delar stam med uppslagsordet: ersätt stammen, behåll ändelsen.
  if (p >= Math.min(ruleLemma.length, form.length) - 2 && p >= 2) {
    const keep = attested.length - (ruleLemma.length - p);
    if (keep < 2) return form;
    return attested.slice(0, keep) + form.slice(p);
  }
  // Oregelbunden böjning (er av vera): behåll regelformen.
  return form;
}

// --- Runsvenska (vikingatida östnordiska, ca 1000) -----------------------------------------

function runSwedish(w, token) {
  let s = w
    .replace(/ei/g, 'æi')
    .replace(/ey/g, 'øy')
    .replace(/[öǫ]/g, 'a') // inget u-omljud i östnordiskan: bǫrn > barn
    .replace(/œ/g, 'ø')
    .replace(/pt/g, 'ft')
    .replace(/^e(?=[^i])/, 'æ');
  s = dropAcute(s).replace(/j/g, 'i');
  // r av urnordiskt *z (ʀ): nominativändelser och några vanliga ord.
  const m = token.morph ?? '';
  if (/(^|\.)nom(\.|$)/.test(m) && /[^aeiouyæør]r$|[ai]r$/.test(s) && ['n', 'a', 'pron', 'pn'].includes(token.pos)) s = s.replace(/r$/, 'ʀ');
  if (/^(yfir|fyrir|eptir|vér|þér|mér|sér|þeir)$/.test(w)) s = s.replace(/r$/, 'ʀ');
  return s;
}

// --- Forngutniska (ca 1350) ----------------------------------------------------------------

function oldGutnish(w) {
  let s = w
    .replace(/ei/g, 'ai') // steinn > stain
    .replace(/ey/g, 'oy') // ey > oy
    .replace(/j[óú]/g, 'iau') // þjóð > þiauþ
    .replace(/^([^aeiouyæøáéíóúýöǫ]*)j[aá]/, '$1ia')
    .replace(/^([^aeiouyæøáéíóúýöǫ]*)j[öǫ]/, '$1ia')
    .replace(/[öǫ]/g, 'a')
    .replace(/œ/g, 'y')
    .replace(/æ/g, 'e');
  s = dropAcute(s);
  s = s.replace(/ð/g, 'þ').replace(/j/g, 'i');
  return s;
}

// --- Urnordiska (ca 500, experimentell) ----------------------------------------------------

// Urgermansk uppslagsform → urnordisk, med böjningsklass.
function pgmcToPN(w, pos = 'v') {
  w = w.replace(/-$/, '');
  const pn = s => s
    .replace(/ē/g, 'ā').replace(/[ǭô]/g, 'ō').replace(/ą/g, 'a').replace(/į/g, 'i').replace(/ų/g, 'u')
    .replace(/ƀ/g, 'b').replace(/[đð]/g, 'd').replace(/ǥ/g, 'g').replace(/eu/g, 'iu').replace(/z/g, 'ʀ');
  const rules = [
    [/janą$/, 'v-j', 'jan'], [/ōną$/, 'v-o', 'ōn'], [/āną$/, 'v-a', 'ān'], [/aną$/, 'v', 'an'],
    [/ijaz$/, 'a-m', 'ijaʀ'], [/jaz$/, 'a-m', 'jaʀ'], [/az$/, 'a-m', 'aʀ'], [/iz$/, 'i-m', 'iʀ'], [/uz$/, 'u-m', 'uʀ'],
    [/ją$/, 'a-n', 'ja'], [/ą$/, 'a-n', 'a'], [/jō$/, 'o-f', 'ju'], [/ō$/, 'o-f', 'u'], [/ô$/, 'wk-m', 'ō'], [/ǭ$/, 'wk-f', 'ō'],
  ];
  for (const [re, cls, nomEnd] of rules) {
    if (cls.startsWith('v') && pos !== 'v') continue; // substantiv på -aną (gamaną) är neutrer
    if (re.test(w)) {
      const stem = pn(w.replace(re, ''));
      return { stem, cls, lemma: stem + nomEnd };
    }
  }
  return { stem: pn(w), cls: 'x', lemma: pn(w) };
}

const NOUN = {
  'a-m': { sg: ['aʀ', 'a', 'ē', 'as'], pl: ['ōʀ', 'ana', 'umʀ', 'ō'] },
  'i-m': { sg: ['iʀ', 'i', 'ē', 'is'], pl: ['īʀ', 'inʀ', 'imʀ', 'ō'] },
  'u-m': { sg: ['uʀ', 'u', 'iu', 'auʀ'], pl: ['iuʀ', 'unʀ', 'umʀ', 'ō'] },
  'a-n': { sg: ['a', 'a', 'ē', 'as'], pl: ['u', 'u', 'umʀ', 'ō'] },
  'o-f': { sg: ['u', 'ō', 'u', 'ōʀ'], pl: ['ōʀ', 'ōʀ', 'ōmʀ', 'ō'] },
  'wk-m': { sg: ['ō', 'an', 'an', 'an'], pl: ['anʀ', 'anu', 'umʀ', 'anō'] },
  'wk-f': { sg: ['ō', 'ōn', 'ōn', 'ōn'], pl: ['ōnʀ', 'ōnʀ', 'ōmʀ', 'ōnō'] },
};
const CASES = ['nom', 'ack', 'dat', 'gen'];

function inflectPN(info, morph, pos) {
  const parts = (morph ?? '').split('.');
  const has = p => parts.includes(p);
  const { stem, cls } = info;
  if (cls.startsWith('v')) {
    const theme = { v: '', 'v-j': 'j', 'v-o': 'ō', 'v-a': 'ā' }[cls] ?? '';
    const pers = parts.find(p => /^[123](sg|pl)$/.test(p));
    let out;
    if (has('inf')) out = stem + theme + (theme === 'ō' || theme === 'ā' ? 'n' : 'an');
    else if (has('pp')) out = stem + (cls === 'v' ? 'anaʀ' : theme === 'ō' ? 'ōdaʀ' : 'idaʀ');
    else if (has('prp')) out = stem + theme + 'andi';
    else if (has('imp')) out = stem + (theme === 'ō' ? 'ō' : theme === 'j' ? 'i' : '');
    else if (has('pret')) {
      const weak = cls !== 'v';
      const end = weak ? { '1sg': 'idō', '2sg': 'idēʀ', '3sg': 'idē', '1pl': 'idum', '2pl': 'iduþ', '3pl': 'idun' } : { '1sg': '', '2sg': 't', '3sg': '', '1pl': 'um', '2pl': 'uþ', '3pl': 'un' };
      out = stem + (theme === 'ō' && weak ? 'ō' + end[pers ?? '3sg'].slice(1) : end[pers ?? '3sg']);
    } else {
      const end = theme === 'ō'
        ? { '1sg': 'ō', '2sg': 'ōʀ', '3sg': 'ōʀ', '1pl': 'ōm', '2pl': 'ōþ', '3pl': 'ōnd' }
        : { '1sg': 'u', '2sg': 'iʀ', '3sg': 'iʀ', '1pl': 'um', '2pl': 'iþ', '3pl': 'and' };
      out = stem + (theme === 'j' ? 'j' : '') + (has('konj') ? 'ai' : end[pers ?? '3sg']);
    }
    if (has('mp')) out += ' sik';
    if (has('neg')) out = 'ni ' + out;
    return out;
  }
  const c = CASES.indexOf(parts.find(p => CASES.includes(p)) ?? 'nom');
  const num = has('pl') ? 'pl' : 'sg';
  let table = NOUN[cls];
  if (pos === 'a' || (pos === 'pron' && cls === 'a-m')) {
    const g = parts.find(p => ['m', 'f', 'n'].includes(p)) ?? 'm';
    table = has('sv') ? NOUN[g === 'f' ? 'wk-f' : 'wk-m'] : NOUN[{ m: 'a-m', f: 'o-f', n: 'a-n' }[g]];
    if (has('komp')) return stem + 'izō';
    if (has('sup')) return stem + 'istaʀ';
  }
  if (!table) return info.lemma;
  return stem + table[num][c];
}

// Vanliga funktionsord, där urgermanska etymologier inte räcker (uppskattade former).
const PN_WORDS = {
  ek: 'ek', mik: 'mik', mér: 'miʀ', mín: 'mīn', vér: 'wīʀ', oss: 'uns', þú: 'þū', þik: 'þik', þér: 'þiʀ', þín: 'þīn',
  sik: 'sik', sér: 'siʀ', sín: 'sīn', ok: 'auk', en: 'an', at: 'at', er: 'eʀ', es: 'eʀ', í: 'in', á: 'ana', til: 'til',
  með: 'miþ', af: 'af', um: 'umbi', of: 'umbi', við: 'wiþ', yfir: 'ubiʀ', fyrir: 'furiʀ', ór: 'uʀ', eða: 'eþþau', ef: 'ibu',
  né: 'ni', ekki: 'ni', eigi: 'ni', svá: 'swā', þá: 'þan', nú: 'nū', hvar: 'hwar', hvat: 'hwat', sá: 'sāʀ', sú: 'sū',
  þat: 'þat', þeir: 'þaiʀ', þeim: 'þaimʀ', þess: 'þes', því: 'þē', hann: 'hānaʀ', hon: 'hānu', hans: 'hānas', hánum: 'hānumē',
  ey: 'aiwa', æ: 'aiwa', aldri: 'aiwa ni', allr: 'allaʀ', margr: 'managaʀ', engi: 'ni ainaʀ',
};

function protoNorseFallback(w) {
  let s = w.replace(/[öǫ]/g, 'a').replace(/œ/g, 'ō').replace(/æ/g, 'ā').replace(/ei/g, 'ai').replace(/ey/g, 'au').replace(/ð/g, 'd');
  s = s.replace(/([^aeiouyāēīōū])r$/, '$1aʀ').replace(/á/g, 'ā').replace(/é/g, 'ē').replace(/í/g, 'ī').replace(/ó/g, 'ō').replace(/ú/g, 'ū').replace(/ý/g, 'iu');
  return s;
}

// --- Gemensamt gränssnitt -------------------------------------------------------------------

// tokens: [{ norm, lemma, pos, morph, key }] per rad. Returnerar text och per uppslagsord vilken
// historisk form och källa som använts.
export function historicalLines(lines, lang, ctx) {
  const forms = new Map(); // key -> { form, source }
  let attested = 0;
  let total = 0;
  const out = lines.map(tokens =>
    tokens.map(t => {
      const w = t.norm.toLowerCase();
      const info = t.lemma ? ctx.info(t.lemma, t.pos) : null;
      let form;
      let source = 'regel';
      if (lang === 'sv-old' || lang === 'da-old') {
        const ruleLemma = t.lemma ? reconstructWord(t.lemma.toLowerCase(), lang) : null;
        let att = lang === 'sv-old' ? info?.osw : info?.oda;
        if (att) source = lang === 'sv-old' && ctx.soederwall.has(oswKey(att)) ? 'Söderwall' : 'Wiktionary';
        else if (lang === 'sv-old' && ruleLemma && ctx.soederwall.has(oswKey(ruleLemma))) {
          att = ruleLemma;
          source = 'Söderwall';
        }
        form = withAttestedStem(reconstructWord(w, lang), ruleLemma, att?.toLowerCase());
        if (t.lemma) forms.set(t.key, { form: att ?? ruleLemma, source });
      } else if (lang === 'svr-old') {
        const r = ctx.rundata.get(onKey(w));
        if (r) {
          form = r.replace(/R/g, 'ʀ');
          source = 'Rundata';
        } else form = runSwedish(w, t);
        if (t.lemma) {
          const rl = ctx.rundata.get(onKey(t.lemma.toLowerCase()));
          forms.set(t.key, { form: rl ? rl.replace(/R/g, 'ʀ') : runSwedish(t.lemma.toLowerCase(), { ...t, morph: 'nom' }), source: rl ? 'Rundata' : source });
        }
      } else if (lang === 'gut-old') {
        const ruleLemma = t.lemma ? oldGutnish(t.lemma.toLowerCase()) : null;
        const att = info?.ogt?.toLowerCase();
        if (att) source = 'Wiktionary';
        form = withAttestedStem(oldGutnish(w), ruleLemma, att);
        if (t.lemma) forms.set(t.key, { form: att ?? ruleLemma, source });
      } else if (lang === 'urn-old') {
        if (PN_WORDS[w]) {
          form = PN_WORDS[w];
          source = 'regel';
        } else if (info?.pn || info?.pgmc) {
          const base = info.pgmc ? pgmcToPN(info.pgmc, t.pos) : { stem: info.pn.replace(/(aʀ|iʀ|uʀ|a|u|ō)$/, ''), cls: 'x', lemma: info.pn };
          if (info.pn) base.lemma = info.pn;
          form = inflectPN(base, t.morph, t.pos);
          source = info.pn ? 'Wiktionary, urnordiska' : 'Wiktionary, urgermanska';
        } else form = protoNorseFallback(w);
        if (t.lemma) forms.set(t.key, { form: info?.pn ?? (info?.pgmc ? pgmcToPN(info.pgmc, t.pos).lemma : protoNorseFallback(t.lemma.toLowerCase())), source });
      }
      total++;
      if (source !== 'regel') attested++;
      return keepCase(t.norm, form);
    }).join(' '),
  );
  return { text: out.join('\n'), forms, attested, total };
}

