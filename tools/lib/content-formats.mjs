// Textformat som verktygen läser som indata (innehållet självt finns i databasen):
//
// Blockformat (t.ex. en ny dikts text till suggest-gloss.mjs):
//   # kommentar
//   § 12
//   versrad
//   versrad
//
// Strofformat (import-stanzas.mjs; suggest-gloss.mjs skriver ut glosdelen i samma form):
//   @work lokasenna                    verket (krävs)
//   @source ai                         källa för glosor och lager utan egen källa (standard ai)
//   @status ai-utkast                  status för dem (standard ai-utkast)
//   @refrain lokasenna/thegi           ett omkväde som rader kan höra till (ref-raden nedan)
//   @lemma Vafþrúðnir.pn               nytt eller ändrat uppslagsord, följt av:
//     cog sv Vafþrúðnir | namn           släktord per språk (sv da no en fo) med anteckning; '-' = inget
//     gloss fo Vafþrúðnir                glosa per uppslagsord (fo, en-old)
//     part 1 heimr.n heims m.sg.gen      del i ett sammansatt ord: nr, uppslagsord, form, böjning
//     variant opt                        stavningsvariant
//     theme hastar                       tema som ordet hör till (strofer med ordet får temat)
//     note …                             redaktionell anteckning
//   § 12                               strofen (ersätter dess versrader, ord och glosor)
//   = Hvat ’s með ásum?                versrad, följd av ett ord per ord på varje rad:
//   sv vad är med asar                   glosor (sv da no en; flera ord skrivs ihop med _)
//   lem hvat.pron vera.v með.prep áss.n  uppslagsord (huvudord[~homonym].ordklass)
//   mor n.sg.nom pres.ind.3sg - m.pl.dat böjning ('-' = ingen)
//   ref lokasenna/thegi 1              (valfritt) raden är rad 1 i omkvädet
//   [sv literal] text …                textlager för strofen: [språk lager] eller [språk lager källa],
//   [sv lines]                         med texten på samma rad eller på raderna därefter
//   översättning ¦ förklaring
// och ordindelningen av en versrad, som används när glosor förs in i databasen.
import { readFileSync } from 'node:fs';

function lines(path) {
  const raw = readFileSync(path, 'utf8');
  // Skydd mot förväxlingsbara kyrilliska tecken (е, о, р …) och osynliga tecken (mjukt bindestreck,
  // nollbreddstecken) som smugit in i texten.
  const bad = raw.match(/[Ѐ-ӿ]/);
  if (bad) throw new Error(`${path}: kyrilliskt tecken "${bad[0]}" vid tecken ${bad.index}`);
  const hidden = raw.match(/[­​-‍⁠]/);
  if (hidden) throw new Error(`${path}: osynligt tecken U+${hidden[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} vid tecken ${hidden.index}`);
  return raw.replace(/^﻿/, '').split(/\r?\n/).map(l => l.trimEnd());
}

// Strofer i blockformat: [{ stanza, text }], där text är versraderna åtskilda av radbrytningar.
export function parseStanzas(path) {
  const out = [];
  let cur = null;
  for (const text of lines(path)) {
    if (!text.trim() || text.startsWith('#')) continue;
    const s = text.match(/^§\s*(\d+)\s*$/);
    if (s) {
      out.push((cur = { stanza: Number(s[1]), text: '' }));
      continue;
    }
    if (!cur) throw new Error(`${path}: text före första §`);
    cur.text = cur.text ? `${cur.text}\n${text.trim()}` : text.trim();
  }
  return out;
}

const GLOSS_LANGS = ['sv', 'da', 'no', 'en'];
// Strofformatet (se ovan) som { work, source, status, refrains, lemmas, stanzas }. Kontrollerar formen –
// att varje glosrad har lika många ord som versraden – men inte innehållet mot databasen.
// `layers` är de kända lagernamnen (layer_type): bara [språk lager] med ett känt lager inleder ett
// textlager, så att textrader som "[med] tunt ljud" stannar i texten.
export function parseStanzaFile(path, layers) {
  const head = s => {
    const m = s.match(/^\[([a-z]{2,3}(?:-[a-z]+)?)\s+([a-z]+)(?:\s+([\w-]+))?\](?:\s+(.*))?$/);
    return m && layers.has(m[2]) ? m : null;
  };
  const doc = { work: null, source: 'ai', status: 'ai-utkast', refrains: [], lemmas: [], stanzas: [] };
  let stanza = null;
  let line = null;
  let lemma = null;
  let block = null; // pågående textlager
  const fail = (n, msg) => {
    throw new Error(`${path}:${n + 1}: ${msg}`);
  };
  const closeLine = n => {
    if (!line) return;
    for (const k of [...GLOSS_LANGS, 'lem', 'mor'])
      if (!line[k]) fail(n, `raden "${line.text}" saknar ${k}`);
    line = null;
  };
  lines(path).forEach((raw, n) => {
    if (block && !/^(§|=|@|#)/.test(raw) && !head(raw)) {
      if (raw.trim()) block.text = block.text ? `${block.text}\n${raw.trim()}` : raw.trim();
      return;
    }
    block = null;
    const text = raw.trim();
    if (!text || text.startsWith('#')) return;

    let m;
    if ((m = text.match(/^@(work|source|status)\s+(\S+)$/))) doc[m[1]] = m[2];
    else if ((m = text.match(/^@refrain\s+(\S+)(?:\s+(.+))?$/))) doc.refrains.push({ id: m[1], note: m[2] ?? null });
    else if ((m = text.match(/^@lemma\s+(\S+)$/))) {
      closeLine(n);
      stanza = null;
      doc.lemmas.push((lemma = { key: m[1], cog: {}, gloss: {}, parts: [], variants: [], themes: [], note: null }));
    } else if ((m = text.match(/^§\s*(\d+)$/))) {
      closeLine(n);
      lemma = null;
      doc.stanzas.push((stanza = { number: Number(m[1]), lines: [], texts: [] }));
    } else if ((m = head(text))) {
      if (!stanza) fail(n, 'textlager utanför en strof');
      closeLine(n);
      stanza.texts.push((block = { lang: m[1], layer: m[2], source: m[3] ?? null, text: m[4]?.trim() ?? '' }));
    } else if (text.startsWith('= ')) {
      if (!stanza) fail(n, 'versrad utanför en strof');
      closeLine(n);
      stanza.lines.push((line = { text: text.slice(2).trim(), words: tokenize(text.slice(2)), ref: null }));
    } else if (lemma && (m = text.match(/^(cog|gloss|part|variant|theme|note)\s+(.*)$/))) {
      const rest = m[2].trim();
      if (m[1] === 'note') lemma.note = rest;
      else if (m[1] === 'variant') lemma.variants.push(rest);
      else if (m[1] === 'theme') lemma.themes.push(...rest.split(/\s+/));
      else if (m[1] === 'part') {
        const [no, key, form, morph = null] = rest.split(/\s+/);
        lemma.parts.push({ no: Number(no), key, form, morph: morph === '-' ? null : morph });
      } else {
        const [, lang, value] = rest.match(/^(\S+)\s+(.*)$/) ?? fail(n, `${m[1]} saknar språk eller värde`);
        if (m[1] === 'gloss') lemma.gloss[lang] = value;
        else {
          const [word, note = null] = value.split(/\s*\|\s*/);
          lemma.cog[lang] = { word: word === '-' ? null : word, note };
        }
      }
    } else if (line && (m = text.match(/^(sv|da|no|en|lem|mor)\s+(.*)$/))) {
      const words = m[2].trim().split(/\s+/);
      if (words.length !== line.words.length)
        fail(n, `${m[1]} har ${words.length} ord, raden "${line.text}" har ${line.words.length}`);
      line[m[1]] = words;
    } else if (line && (m = text.match(/^ref\s+(\S+)\s+(\d+)$/))) line.ref = { id: m[1], line: Number(m[2]) };
    else fail(n, `okänd rad: ${text}`);
  });
  closeLine(-1);
  if (!doc.work) throw new Error(`${path}: @work saknas`);
  return doc;
}

// Delar en versrad i ord. Skiljetecken följer med ordet för visning men tas bort i `bare`.
export function tokenize(line) {
  return line
    .split(/\s+/)
    .filter(Boolean)
    .map(w => ({ surface: w, bare: w.replace(/^[«»"“”„'(\[]+|[«»"“”'.,;:!?)\]]+$/g, '') }))
    .filter(t => /\p{L}/u.test(t.bare)); // fristående tankstreck o.d. är inga ord
}
