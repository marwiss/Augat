// Radbryter den diplomatariska texten (skriven som löpande text, som i handskriften) efter
// den normaliserade textens versrader.
//
// Varje versrads första ord letas upp i den diplomatariska ordföljden efter stavningslikhet
// (diakritikvikt, medeltida bokstäver upplösta) och närhet till den förväntade positionen.
// Radstarterna väljs tillsammans för hela strofen (dynamisk programmering), så att en rad
// som handskriften förkortar bort – t.ex. "ð. ꝼ." för en upprepad rad – kan hoppas över i
// stället för att ta ett ord som hör till en senare rad. Förkortningar som "ð." räknas som
// träff på samma begynnelsebokstav.
import { fold } from '../../js/fold.js';

// Utgivarens normalisering skiljer sig ibland från handskriftens ordform (of/um, es/er, an/en).
const EQUIV = { of: 'um', es: 'er', s: 'er', an: 'en' };
const base = s => {
  // þ/ð, v/u och c/q/k skrivs olika i handskriften och utgåvan; dubbelteckning ignoreras.
  const k = s.replace(/th/g, 'd').replace(/[^a-z]/g, '').replace(/v/g, 'u').replace(/[cq]/g, 'k').replace(/(.)\1/g, '$1');
  return EQUIV[k] ?? k;
};
const dkey = w => base(fold(w.replace(/[{}]/g, '').replace(/ᛘ/g, 'madr')));
const nkey = w => base(fold(w));

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const sim = (a, b) => (!a || !b ? 0 : 1 - lev(a, b) / Math.max(a.length, b.length));

// Hur väl det diplomatariska ordet på plats j kan inleda en rad som börjar med nFirst (nSecond).
function score(dWords, j, nFirst, nSecond) {
  const raw = dWords[j];
  if (/^\p{L}\.$/u.test(raw)) return dkey(raw)[0] === nFirst[0] ? 0.75 : 0;
  const k = dkey(raw);
  const one = sim(k, nFirst);
  // Hopskrivet i handskriften (aꝼletı = á flęti) eller isärskrivet (ꜹga bragðı = augabragði).
  const joined = nSecond ? sim(k, nFirst + nSecond) * 0.95 : 0;
  const split = j + 1 < dWords.length ? sim(k + dkey(dWords[j + 1]), nFirst) * 0.9 : 0;
  const prefix = k.length > 1 && nFirst.length > 1 && (k.startsWith(nFirst) || nFirst.startsWith(k)) ? 0.7 : 0;
  // Andra ordet i raden stämmer: stöder att raden börjar här.
  const next = nSecond && j + 1 < dWords.length ? 0.15 * sim(dkey(dWords[j + 1]), nSecond) : 0;
  return Math.max(one, joined, split, prefix) + next;
}

const MIN = 0.5; // lägsta godtagbara träff för en radstart
const SKIP = 0.25; // kostnad för att hoppa över en rad (förkortad i handskriften)

export function rebreakDipl(dipl, norm) {
  const nLines = norm.split('\n').map(l => l.split(/\s+/).filter(w => nkey(w)));
  if (nLines.length < 2) return dipl;
  const dWords = dipl.replace(/\n/g, ' ').split(/\s+/).filter(Boolean);
  const D = dWords.length;
  if (D < 2) return dipl;
  const total = nLines.reduce((s, l) => s + l.join('').length, 0) || 1;
  const expected = [];
  let acc = 0;
  for (const l of nLines) {
    expected.push((D * acc) / total);
    acc += l.join('').length;
  }
  // best[j] = högsta poäng där senaste placerade radstart är j; spåra radstarter.
  let states = new Map([[0, { score: 0, starts: [0] }]]);
  for (let i = 1; i < nLines.length; i++) {
    const [first, second] = [nkey(nLines[i][0] ?? ''), nkey(nLines[i][1] ?? '')];
    const next = new Map();
    const put = (j, st) => {
      if (!next.has(j) || next.get(j).score < st.score) next.set(j, st);
    };
    for (const [last, st] of states) {
      put(last, { score: st.score - SKIP, starts: st.starts }); // hoppa över raden
      for (let j = last + 1; j < D; j++) {
        const s = score(dWords, j, first, second);
        if (s < MIN) continue;
        put(j, { score: st.score + s - 0.02 * Math.abs(j - expected[i]), starts: [...st.starts, j] });
      }
    }
    states = next;
  }
  const best = [...states.values()].sort((a, b) => b.score - a.score)[0];
  return best.starts.map((s, i) => dWords.slice(s, best.starts[i + 1] ?? D).join(' ')).join('\n');
}
