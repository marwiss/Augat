// Hämtar källorna för de historiska språkformerna till sources/ (används av derive.mjs):
//   sources/kaikki/old-norse.jsonl       Wiktionary via kaikki.org (CC BY-SA)
//   sources/soederwall/soederwall.xml    Söderwalls medeltidsordbok, Språkbanken (CC BY 4.0)
//   sources/rundata/srd/                 Samnordisk runtextdatabas, textfiler (ODbL/DbCL)
// Rundata: användarvillkoren ber om att Uppsala runforum underrättas när databasen används i
// egna tillämpningar, och att databasen anges vid namn med länk.
//
// Användning: node tools/fetch-historical.mjs [--force]
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';

const force = process.argv.includes('--force');
const FILES = [
  ['kaikki/old-norse.jsonl', 'https://kaikki.org/dictionary/Old%20Norse/kaikki.org-dictionary-OldNorse.jsonl'],
  ['soederwall/soederwall.xml', 'https://svn.spraakbanken.gu.se/sb-arkiv/pub/lmf/soederwall/soederwall.xml'],
  ['rundata/srd2014.zip', 'http://www.runforum.nordiska.uu.se/filer/srd2014.zip'],
];

for (const [rel, url] of FILES) {
  const out = join(ROOT, 'sources', rel);
  if (existsSync(out) && !force) {
    console.log(`finns redan: sources/${rel}`);
    continue;
  }
  mkdirSync(join(out, '..'), { recursive: true });
  process.stdout.write(`hämtar ${url} … `);
  const res = await fetch(url);
  if (!res.ok) {
    console.log(`misslyckades (${res.status})`);
    continue;
  }
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  console.log('klart');
}

// Packa upp Rundata (tar finns i Windows 10+, macOS och Linux och klarar zip).
const zip = join(ROOT, 'sources', 'rundata', 'srd2014.zip');
const dir = join(ROOT, 'sources', 'rundata', 'srd');
if (existsSync(zip) && (!existsSync(join(dir, 'FORNSPR')) || force)) {
  mkdirSync(dir, { recursive: true });
  const r = spawnSync('tar', ['-xf', zip, '-C', dir]);
  console.log(r.status === 0 ? 'packade upp Rundata' : `kunde inte packa upp ${zip}: ${r.stderr}`);
}
console.log('Kör node tools/derive.mjs för att räkna om de historiska lagren.');
