// För in inspelningar exporterade från /spela-in (zip-fil eller uppackad mapp) i appen.
// Användning: node tools/import-recordings.mjs <inspelningar.zip | mapp> [--work havamal]
// Varje fil [<verk>.]NNN.<språk>.<lager>.(webm|ogg|m4a|mp3|wav) konverteras med ffmpeg till MP3
// (mono, ljudnivån utjämnad) i audio/<verk>/NNN.<språk>.<lager>.mp3. Utan verksprefix gäller --work. Utan ".tts" i namnet räknas filen
// som inspelning och går före talsyntesen. Uppläsarna förs in i tabellen recording i databasen.
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { ROOT } from './lib/paths.mjs';
import { readZip } from './lib/zip.mjs';
import { openDb } from './lib/content-db.mjs';
import { args, option } from './lib/cli.mjs';

const src = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--work');
const work = option('--work') ?? 'havamal';
if (!src || !existsSync(src)) {
  console.error('Användning: node tools/import-recordings.mjs <inspelningar.zip | mapp> [--work havamal]');
  process.exit(1);
}

const ffmpeg = ['ffmpeg', join(homedir(), 'AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe'), 'C:/ffmpeg/bin/ffmpeg.exe', 'C:/Program Files/ffmpeg/bin/ffmpeg.exe']
  .find(c => spawnSync(c, ['-version']).status === 0);
if (!ffmpeg) {
  console.error('ffmpeg behövs för att konvertera inspelningarna (winget install ffmpeg).');
  process.exit(1);
}

// Filerna: ur zip-arkivet eller mappen.
const files = statSync(src).isDirectory()
  ? readdirSync(src, { withFileTypes: true }).filter(e => e.isFile()).map(e => ({ name: e.name, data: readFileSync(join(src, e.name)) }))
  : readZip(readFileSync(src)).map(e => ({ name: basename(e.name), data: e.data }));

const tmp = mkdtempSync(join(tmpdir(), 'inspelning-'));
const manifest = new Map();
const listFile = files.find(f => f.name === 'inspelningar.tsv');
if (listFile)
  for (const line of listFile.data.toString('utf8').replace(/\r\n/g, '\n').trim().split('\n').slice(1)) {
    const [file, reader, date] = line.split('\t');
    manifest.set(file.replace(/\.[a-z0-9]+$/, ''), { reader, date });
  }

// Befintlig förteckning över uppläsare per verk (en rad per ljudfil).
const recorded = new Map(); // audio/<verk>/<fil> -> { reader, date }
const worksSeen = new Set();

let n = 0;
const skipped = [];
for (const f of files) {
  const m = f.name.match(/^(?:([a-z][a-z0-9-]*)\.)?(\d{3})\.([a-z-]+)\.([a-z]+)\.(webm|ogg|m4a|mp3|wav|opus)$/);
  if (!m) {
    if (f.name !== 'inspelningar.tsv') skipped.push(f.name);
    continue;
  }
  if (!f.data) {
    skipped.push(`${f.name} (komprimeringsmetoden stöds inte)`);
    continue;
  }
  const fileWork = m[1] ?? work;
  const stem = `${m[2]}.${m[3]}.${m[4]}`;
  const input = join(tmp, f.name);
  writeFileSync(input, f.data);
  const outDir = join(ROOT, 'audio', fileWork);
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${stem}.mp3`);
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', input, '-ac', '1', '-ar', '44100', '-af', 'loudnorm=I=-18:TP=-2', '-q:a', '5', out]);
  if (r.status !== 0) {
    skipped.push(`${f.name} (ffmpeg: ${r.stderr.toString().trim().split('\n').pop()})`);
    continue;
  }
  recorded.set(`audio/${fileWork}/${stem}.mp3`, manifest.get(f.name.replace(/\.[a-z0-9]+$/, '')) ?? { reader: null, date: null });
  worksSeen.add(fileWork);
  n++;
}
rmSync(tmp, { recursive: true, force: true });

// Uppläsarna förs in i databasen (tabellen recording).
if (recorded.size) {
  const db = openDb({ write: true, label: 'fore-import-recordings' });
  const up = db.prepare('INSERT INTO recording (path, reader, date) VALUES (?, ?, ?) ON CONFLICT(path) DO UPDATE SET reader = excluded.reader, date = excluded.date');
  for (const [path, v] of recorded) up.run(path, v.reader || null, v.date || null);
  db.close();
}
console.log(`Importerade ${n} inspelningar till ${[...worksSeen].map(w => `audio/${w}/`).join(', ') || 'audio/'}.`);
if (skipped.length) console.log(`Hoppade över: ${skipped.join(', ')}`);
if (n) console.log('Kör nu: node tools/derive.mjs');
