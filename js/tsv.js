// Fält i granskningsfilerna (TSV): tabb blir mellanslag, radbrytning \n och omvänt snedstreck \\.
// Delas av granskningsvyerna och tools/apply-review.mjs.
export const tsvEscape = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/\t/g, ' ').replace(/\r?\n/g, '\\n');
export const tsvUnescape = v => (v ?? '').replace(/\\(\\|n)/g, (_, c) => (c === 'n' ? '\n' : '\\'));

// Tabell med rubrikrad → lista med objekt. Tål BOM (filer sparade i kalkylprogram) och CRLF.
export function parseTsv(text) {
  const [head, ...rows] = text.replace(/^﻿/, '').replace(/\r\n/g, '\n').split('\n').filter(l => l.trim());
  if (!head) return [];
  const cols = head.split('\t');
  return rows.map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], tsvUnescape(v)])));
}
