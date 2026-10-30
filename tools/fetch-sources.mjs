// Laddar ned källtexter till sources/ och manuskriptfoton till img/. Adresserna står i databasen:
// source.url + source.file, och manuscript.image_url ({n} = folio.photo).
// Användning: node tools/fetch-sources.mjs [--force]
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { openDb } from './lib/content-db.mjs';
import { APP } from '../js/app-info.js';

const UA = `${APP.slug}/1.0 (study app for the Poetic Edda)`;
const force = process.argv.includes('--force');
const srcDir = join(ROOT, 'sources');
mkdirSync(srcDir, { recursive: true });
const db = openDb();

async function download(url, dest, binary = false) {
  if (existsSync(dest) && !force) {
    console.log(`  finns redan: ${dest}`);
    return;
  }
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const data = binary ? Buffer.from(await res.arrayBuffer()) : await res.text();
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, data);
  console.log(`  hämtad: ${dest} (${data.length} byte)`);
}

for (const s of db.prepare('SELECT id, url, file FROM source WHERE file IS NOT NULL AND url IS NOT NULL').all()) {
  console.log(`${s.id}: ${s.url}`);
  await download(s.url, join(srcDir, s.file));
}

for (const ms of db.prepare('SELECT * FROM manuscript WHERE image_url IS NOT NULL').all()) {
  console.log(`Manuskriptfoton: ${ms.shelfmark}`);
  for (const f of db.prepare('SELECT name, photo, image_path FROM folio WHERE manuscript_id = ? AND photo IS NOT NULL ORDER BY sort').all(ms.id))
    await download(ms.image_url.replace('{n}', f.photo), join(ROOT, f.image_path), true);
}
