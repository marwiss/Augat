// Inläsare för källformaten. Alla returnerar Map<strofnummer, { verse: string, notes?: string }>.
import { stripTags, cleanLine, decodeEntities } from './html.mjs';

const lines = s => s.split('\n').map(cleanLine).filter(Boolean).join('\n');

// heimskringla.no: <dl><dd><dl><dd><b>N.</b></dd><dd>rad</dd>…</dl></dd></dl>,
// eventuellt följt av <blockquote> med kommentar (Finnur Jónsson). I dialogdikterna står talaren
// före numret ("Óðinn kvað: 1.", "Br. kv. 8." = Bragi kvað) och sparas som speaker, som i utgåvan.
export function heimskringla(html) {
  const out = new Map();
  const re =
    /<dd>(?:<b>)?\s*(?:((?:[^<\d&]|&#?\w+;)+?)\s+kv(?:\.|að:)\s*)?(\d+)\.?\s*(?:<\/b>)?<\/dd>([\s\S]*?)<\/dl>|<blockquote>([\s\S]*?)<\/blockquote>/g;
  let last = null;
  for (const m of html.matchAll(re)) {
    if (m[2]) {
      const n = Number(m[2]);
      // " *" efter en rad är Finnur Jónssons markering, inte en del av texten.
      const verse = [...m[3].matchAll(/<dd>([\s\S]*?)<\/dd>/g)]
        .map(d => cleanLine(stripTags(d[1])).replace(/\s*\*$/, ''))
        .filter(Boolean)
        .join('\n');
      if (out.has(n)) out.get(n).verse += '\n' + verse;
      else out.set(n, m[1] ? { verse, speaker: decodeEntities(m[1]) } : { verse });
      last = n;
    } else if (last != null) {
      const note = lines(stripTags(m[4]).replace(/^\s*\d+\.\s*/, ''));
      if (note) {
        const e = out.get(last);
        e.notes = e.notes ? e.notes + '\n' + note : note;
      }
    }
  }
  return out;
}

// heimskringla.no, variant: <blockquote><p>N.<br/>rad<br/>…</p></blockquote> (Mortensson-Egnund, Olaf Hansen).
// En kort rad som slutar med kolon direkt före ett strofnummer är talarens namn ("Loke:", "Odin kvad:")
// och sparas som speaker; prosastycken mellan stroferna (rader över 120 tecken) hoppas över. Börjar
// numreringen om från 1 följer en bilaga (t.ex. Olaf Hansens "Indskudte vers"), som tolkas för sig
// (tolken heimskringla-br-bilaga, med { appendix: true }).
export function heimskringlaBr(html, { appendix: wantAppendix = false } = {}) {
  const out = new Map();
  // "53. (57)": utgivarens nummer följt av standardnumret när strofen är flyttad.
  // "38 (H. 31).": hänvisning till Hauksbók – utgivarens nummer gäller.
  const number = l => l.match(/^(\d+)\.?(?:\s*\((?:(\d+)|[A-Z]\.\s*[\d–-]+)\))?\.?$/);
  const lines = [...html.matchAll(/<blockquote>([\s\S]*?)<\/blockquote>/g)]
    .flatMap(bq => stripTags(bq[1]).split('\n').map(cleanLine))
    .filter(Boolean);
  const isSpeaker = i => /^\p{Lu}\p{L}*(?: \p{L}+){0,2}:$/u.test(lines[i] ?? '') && number(lines[i + 1] ?? '');
  let cur = null;
  let last = 0; // senaste numret i huvudtexten (även när den hoppas över)
  let appendix = false;
  lines.forEach((l, i) => {
    const m = number(l);
    if (m && !appendix) {
      if (Number(m[1]) === 1 && last > 2) (appendix = true), (cur = null);
      else last = Number(m[1]);
    }
    if (appendix !== wantAppendix) return;
    if (m) {
      let n = Number(m[2] ?? m[1]);
      // Tryckfel i källan: "7." mellan 46 och 48 betyder 47.
      if (cur != null && n <= cur && String(cur + 1).endsWith(String(n))) n = cur + 1;
      cur = n;
      out.set(cur, isSpeaker(i - 1) ? { verse: '', speaker: lines[i - 1].slice(0, -1) } : { verse: '' });
    } else if (cur != null && l.length <= 120 && !/^\([A-Z]\.\s*[\d–-]+\)\.?$/.test(l) && !isSpeaker(i)) {
      const e = out.get(cur);
      e.verse = e.verse ? e.verse + '\n' + l : l;
    }
  });
  return out;
}

const unwiki = s =>
  s
    .replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/<[^>]+>/g, '');

// is.wikisource: rader som börjar med ":", strofer inleds med :'''N.''' eller en egen rad ":N.".
// Rader med bara punkter markerar en lucka i texten och hoppas över.
export function wikisourceIs(text) {
  const out = new Map();
  const groups = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const h = raw.match(/^==\s*(.+?)\s*==\s*$/);
    if (h) {
      groups.push({ title: h[1], first: null });
      continue;
    }
    const m = raw.match(/^:\s*(?:'''(\d+)\.'''|(\d+)\.(?=\s*$))\s*(.*)$/);
    if (m) {
      cur = Number(m[1] ?? m[2]);
      out.set(cur, { verse: cleanLine(decodeEntities(unwiki(m[3]))) });
      const g = groups[groups.length - 1];
      if (g && g.first == null) g.first = cur;
      continue;
    }
    if (cur != null && raw.startsWith(':')) {
      const l = cleanLine(decodeEntities(unwiki(raw.slice(1))));
      if (l && !/^[.\s]+$/.test(l)) out.get(cur).verse = out.get(cur).verse ? out.get(cur).verse + '\n' + l : l;
    }
  }
  out.groups = groups;
  return out;
}

// Wikisource <poem>: strofer separerade med tomrad, inledda med "N. ". I dialogdikterna står talaren
// på en egen rad före numret ("''Oden sade:''") och sparas som speaker.
export function wikisourcePoem(text) {
  const out = new Map();
  const body = [...text.matchAll(/<poem>([\s\S]*?)<\/poem>/g)]
    .map(m => m[1])
    .join('\n\n')
    .replace(/^:?[—–-]{3,}\s*$/gm, ''); // avdelare som ":—————" bryter strofen
  let cur = null;
  for (const block of body.split(/\n\s*\n/)) {
    const ls = block.split('\n').map(l => cleanLine(decodeEntities(unwiki(l)))).filter(Boolean);
    if (!ls.length) continue;
    const speaker = ls.length > 1 && /:$/.test(ls[0]) && /^\d+\.\s/.test(ls[1]) ? ls.shift().replace(/:$/, '') : null;
    const m = ls[0].match(/^(\d+)\.\s*(.*)$/);
    if (m) {
      cur = Number(m[1]);
      ls[0] = m[2];
      const verse = ls.filter(Boolean).join('\n');
      out.set(cur, speaker ? { verse, speaker } : { verse });
    } else if (cur != null) {
      out.get(cur).verse += '\n' + ls.join('\n');
    }
  }
  return out;
}

// Wikisource renderad HTML med ws-poem-stanza / ws-poem-versenum / ws-poem-line.
export function wikisourceRender(html) {
  const out = new Map();
  const clean = html
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<sup[\s\S]*?<\/sup>/g, '')
    .replace(/<span class="wst-cesura"[\s\S]*?<\/span><\/span>/g, ' ');
  let cur = null;
  for (const chunk of clean.split(/<div class="ws-poem-stanza"[^>]*>/).slice(1)) {
    const vn = chunk.match(/<span class="ws-poem-versenum"[^>]*>\s*(\d+)\.\s*<\/span>/);
    const ls = [...chunk.matchAll(/<span class="ws-poem-line"[^>]*>([\s\S]*?)<span class="ws-poem-break"/g)]
      .map(m => cleanLine(stripTags(m[1])))
      .filter(Boolean);
    if (vn) {
      cur = Number(vn[1]);
      // Dialogdikterna: strofen inleds med talaren, "Othin spake:".
      const speaker = /^\p{Lu}\p{L}*(?: \p{L}+)? spake:$/u.test(ls[0] ?? '') ? ls.shift().replace(/ spake:$/, '') : null;
      out.set(cur, speaker ? { verse: ls.join('\n'), speaker } : { verse: ls.join('\n') });
    } else if (cur != null && ls.length) {
      out.get(cur).verse += '\n' + ls.join('\n');
    }
  }
  return out;
}

export const parsers = {
  heimskringla,
  'heimskringla-br': html => heimskringlaBr(html),
  'heimskringla-br-bilaga': html => heimskringlaBr(html, { appendix: true }),
  'wikisource-is': wikisourceIs,
  'wikisource-poem': wikisourcePoem,
  'wikisource-render': wikisourceRender,
};
