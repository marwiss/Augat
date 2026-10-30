// För in schemaändringar i den befintliga databasen. Eftersom databasen är källan räcker det inte att
// ändra tools/schema.sql (som beskriver det senaste schemat för nya databaser): varje ändring läggs också
// som en migrering tools/migrations/NNN-namn.sql, där NNN är den schemaversion migreringen leder till.
// Verktyget kör de migreringar som är nyare än meta.schema_version, i ordning och i en transaktion var.
// Användning: node tools/upgrade-db.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { openDb, transaction } from './lib/content-db.mjs';

const dir = join(ROOT, 'tools', 'migrations');
const db = openDb({ write: true, label: 'fore-upgrade-db' });
const current = Number(db.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get()?.value ?? 0);
const pending = readdirSync(dir).filter(f => /^\d{3}-.*\.sql$/.test(f)).map(f => ({ f, v: Number(f.slice(0, 3)) })).filter(m => m.v > current).sort((a, b) => a.v - b.v);

for (const m of pending)
  transaction(db, () => {
    db.exec(readFileSync(join(dir, m.f), 'utf8'));
    db.prepare("INSERT INTO meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(String(m.v));
    console.log(`  ${m.f}`);
  });
console.log(pending.length ? `Schemaversion ${pending.at(-1).v}.` : `Schemat är aktuellt (version ${current}).`);
db.close();
