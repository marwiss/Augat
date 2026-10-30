// Skapar databasen på nytt ur tools/schema.sql och en textexport (export-content.mjs) och
// räknar sedan fram de härledda tabellerna. Den befintliga databasen sparas först i db/backup/.
// Användning: node tools/import-content.mjs <innehall.sql>
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { backupDb, DB_PATH } from './lib/content-db.mjs';

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('Användning: node tools/import-content.mjs <innehall.sql>');
  process.exit(1);
}
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(join(ROOT, 'tools', 'schema.sql'), 'utf8'));
db.exec('PRAGMA defer_foreign_keys = ON');
db.exec(readFileSync(file, 'utf8'));
const fk = db.prepare('PRAGMA foreign_key_check').all();
if (fk.length) throw new Error(`främmande nycklar: ${JSON.stringify(fk.slice(0, 5))}`);
const saved = backupDb('fore-import-content');
if (saved) console.log(`Säkerhetskopia: ${saved}`);
if (existsSync(DB_PATH)) rmSync(DB_PATH);
db.exec(`VACUUM INTO '${DB_PATH.replace(/'/g, "''")}'`);
console.log(`Läste in ${file} i ${DB_PATH}. Räknar fram de härledda tabellerna …`);
await import('./derive.mjs');
