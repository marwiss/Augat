// Läser nedladdade källor i sources/ och skriver deras strofer till stanza_text i databasen
// (status 'källa'). Källorna, deras lager och strofkartor står i tabellerna source, source_layer och
// source_map. Alla strofer numreras om till verkets standardnumrering.
// Användning: node tools/parse-sources.mjs [källa …]   (utan argument: alla tolkade källor)
//   Kör sedan node tools/derive.mjs.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parsers } from './lib/parsers.mjs';
import { ROOT } from './lib/paths.mjs';
import { openDb, transaction } from './lib/content-db.mjs';
import { fold } from '../js/fold.js';

const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
const db = openDb({ write: true, label: 'fore-parse-sources' });
const stanzaCount = Object.fromEntries(db.prepare('SELECT id, stanza_count FROM work').all().map(w => [w.id, w.stanza_count]));
const sources = db.prepare('SELECT * FROM source WHERE file IS NOT NULL AND parser IS NOT NULL').all().map(s => ({
  ...s,
  layers: db.prepare('SELECT lang, layer, part FROM source_layer WHERE source_id = ?').all(s.id),
  map: new Map(db.prepare('SELECT source_no, std_no FROM source_map WHERE source_id = ?').all(s.id).map(r => [r.source_no, r.std_no])),
}));

const trigrams = text => {
  const s = ` ${fold(text)} `;
  const set = new Set();
  for (let i = 0; i < s.length - 2; i++) set.add(s.slice(i, i + 3));
  return set;
};
const dice = (a, b) => {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return (2 * inter) / (a.size + b.size || 1);
};

// Parar ihop strofer i `cand` med strofer i `ref` (samma språk, olika stavning).
// 1) Ordningsbevarande sekvensjustering (som Needleman–Wunsch) på textlikhet,
//    så att strofer med samma omkväde (Loddfáfnismál) paras efter position.
// 2) Strofer som utgivaren har flyttat paras sedan med bästa lediga strof.
function alignBySimilarity(cand, ref, threshold = 0.3) {
  const c = [...cand].sort((a, b) => a[0] - b[0]).map(([n, e]) => [n, trigrams(e.verse)]);
  const r = [...ref].sort((a, b) => a[0] - b[0]).map(([n, e]) => [n, trigrams(e.verse)]);
  const sim = c.map(([, a]) => r.map(([, b]) => dice(a, b)));

  const dp = Array.from({ length: c.length + 1 }, () => new Float64Array(r.length + 1));
  for (let i = 1; i <= c.length; i++)
    for (let j = 1; j <= r.length; j++) {
      const s = sim[i - 1][j - 1];
      dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1], s >= threshold ? dp[i - 1][j - 1] + s : -Infinity);
    }

  const map = new Map();
  const score = new Map();
  for (let i = c.length, j = r.length; i > 0 && j > 0; ) {
    const s = sim[i - 1][j - 1];
    if (s >= threshold && dp[i][j] === dp[i - 1][j - 1] + s) {
      map.set(c[i - 1][0], r[j - 1][0]);
      score.set(c[i - 1][0], s);
      i--, j--;
    } else if (dp[i][j] === dp[i - 1][j]) i--;
    else j--;
  }

  const used = new Set(map.values());
  c.forEach(([n], i) => {
    if (map.has(n)) return;
    let best = -1;
    r.forEach(([k], j) => {
      if (!used.has(k) && sim[i][j] >= threshold && (best < 0 || sim[i][j] > sim[i][best])) best = j;
    });
    if (best >= 0) {
      map.set(n, r[best][0]);
      score.set(n, sim[i][best]);
      used.add(r[best][0]);
    }
  });

  // 3) Kvarvarande strofer är oftast halvor som utgivaren delat upp:
  //    slå ihop med den granne (föregående/nästa) vars referensstrof liknar mest.
  c.forEach(([n], i) => {
    if (map.has(n)) return;
    const options = [c[i - 1], c[i + 1]]
      .filter(x => x && map.has(x[0]))
      .map(x => {
        const k = map.get(x[0]);
        return { k, s: sim[i][r.findIndex(([rk]) => rk === k)] };
      })
      .sort((a, b) => b.s - a.s);
    if (options.length) {
      map.set(n, options[0].k);
      score.set(n, options[0].s);
    }
  });

  const report = c
    .map(([n]) => n)
    .filter(n => map.get(n) !== n)
    .map(n => (map.has(n) ? `${n}→${map.get(n)} (${score.get(n).toFixed(2)})` : `${n}→?`));
  return { map, report };
}

const parsed = {};
for (const s of sources) {
  const path = join(ROOT, 'sources', s.file);
  if (!existsSync(path)) {
    console.warn(`${s.id}: saknar ${path} – kör fetch-sources.mjs först`);
    continue;
  }
  parsed[s.id] = parsers[s.parser](readFileSync(path, 'utf8'));
}

const stanzaId = db.prepare('SELECT id FROM stanza WHERE work_id = ? AND number = ?');
const del = db.prepare('DELETE FROM stanza_text WHERE source_id = ? AND lang = ? AND layer = ? AND derived = 0');
const ins = db.prepare("INSERT INTO stanza_text (stanza_id, lang, layer, source_id, status, text) VALUES (?, ?, ?, ?, 'källa', ?)");
for (const s of sources) {
  const m = parsed[s.id];
  if (!m || (only.length && !only.includes(s.id))) continue;

  // Strofkartan: källans nummer -> standardnummer (saknas en rad gäller samma nummer).
  let toStd = n => (s.map.has(n) ? s.map.get(n) : n);
  if (s.align_with) {
    const { map, report } = alignBySimilarity(m, parsed[s.align_with]);
    toStd = n => map.get(n) ?? null;
    if (report.length) console.log(`${s.id}: omnumrering mot ${s.align_with}: ${report.join(', ')}`);
  }

  // Samla per standardnummer; flera källstrofer kan slås ihop till en.
  const byStd = new Map();
  for (const [n, e] of [...m].sort((a, b) => a[0] - b[0])) {
    const std = toStd(n);
    if (std == null || std < 1 || std > stanzaCount[s.work_id]) continue;
    const cur = byStd.get(std);
    if (cur) {
      cur.verse += '\n' + e.verse;
      if (e.notes) cur.notes = cur.notes ? cur.notes + '\n' + e.notes : e.notes;
    } else byStd.set(std, { ...e });
  }

  // Källans rader ersätts i sin helhet (per lager).
  transaction(db, () => {
    for (const { lang, layer, part } of s.layers) {
      del.run(s.id, lang, layer);
      let count = 0;
      for (const [std, e] of byStd) {
        const text = part === 'notes' ? e.notes : e.verse;
        const sid = stanzaId.get(s.work_id, std)?.id;
        if (!text || !sid) continue;
        ins.run(sid, lang, layer, s.id, text);
        count++;
      }
      console.log(`${s.id} → ${lang}/${layer}: ${count} strofer`);
    }
  });
}
db.close();
console.log('Kör nu: node tools/derive.mjs');
