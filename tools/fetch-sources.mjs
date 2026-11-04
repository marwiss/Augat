// Laddar ned källtexter till sources/ och manuskriptfoton till sources/images/, och skalar ned fotona till img/
// (kräver ffmpeg). Adresserna står i databasen: source.url + source.file, och manuscript.image_url ({n} = folio.photo).
// Användning: node tools/fetch-sources.mjs [--force]
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { openDb } from './lib/content-db.mjs';
import { APP } from '../js/app-info.js';

const UA = `${APP.slug}/1.0 (study app for the Poetic Edda)`;
const IMAGE_SIDE = 3000; // längsta sidan på fotona i img/, i bildpunkter
const IMAGE_PAUSE = 30000; // mellan två foton (Crawl-delay i handrit.is/robots.txt), i millisekunder
const force = process.argv.includes('--force');
const srcDir = join(ROOT, 'sources');
mkdirSync(srcDir, { recursive: true });
const db = openDb();

// Returnerar true om filen faktiskt hämtades.
async function download(url, dest, binary = false) {
  if (existsSync(dest) && !force) {
    console.log(`  finns redan: ${dest}`);
    return false;
  }
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const data = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, data);
  console.log(`  hämtad: ${dest} (${data.length} byte)`);
  return true;
}

for (const s of db.prepare('SELECT id, url, file FROM source WHERE file IS NOT NULL AND url IS NOT NULL').all()) {
  console.log(`${s.id}: ${s.url}`);
  await download(s.url, join(srcDir, s.file));
}

for (const ms of db.prepare('SELECT * FROM manuscript WHERE image_url IS NOT NULL').all()) {
  console.log(`Manuskriptfoton: ${ms.shelfmark}`);
  for (const f of db.prepare('SELECT name, photo, image_path FROM folio WHERE manuscript_id = ? AND photo IS NOT NULL ORDER BY sort').all(ms.id)) {
    const raw = join(srcDir, 'images', ms.id, `${f.name}.jpg`);
    if (await download(ms.image_url.replace('{n}', f.photo), raw, true)) await new Promise(r => setTimeout(r, IMAGE_PAUSE));
    const dest = join(ROOT, f.image_path);
    if (existsSync(dest) && !force) continue;
    mkdirSync(dirname(dest), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-vf', `scale='min(iw,${IMAGE_SIDE})':'min(ih,${IMAGE_SIDE})':force_original_aspect_ratio=decrease`, '-q:v', '5', dest]);
    console.log(`  skalad: ${dest}`);
  }
}
