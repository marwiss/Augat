// Gemensamt för verktyg som läser och skriver innehållet i databasen (APP.dbFile; databasen är källan).
// Alla skrivande verktyg tar först en säkerhetskopia (db/backup/) eftersom projektet saknar versionshantering.
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './paths.mjs';
import { APP } from '../../js/app-info.js';

export const DB_PATH = join(ROOT, APP.dbFile);
const BACKUP_DIR = join(ROOT, 'db', 'backup');
const KEEP = 30;

// Kopierar databasen till db/backup/<slug>-<tid>-<etikett>.sqlite och behåller de senaste KEEP.
export function backupDb(label = 'kopia') {
  if (!existsSync(DB_PATH)) return null;
  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dest = join(BACKUP_DIR, `${APP.slug}-${stamp}-${label.replace(/[^\p{L}\d-]+/gu, '_')}.sqlite`);
  copyFileSync(DB_PATH, dest);
  const old = readdirSync(BACKUP_DIR).filter(f => f.startsWith(`${APP.slug}-`) && f.endsWith('.sqlite')).sort();
  for (const f of old.slice(0, Math.max(0, old.length - KEEP))) rmSync(join(BACKUP_DIR, f));
  return dest;
}

// Öppnar databasen. Med write: säkerhetskopia först (om inte backup: false) och främmande nycklar påslagna.
export function openDb({ write = false, label, backup = true } = {}) {
  if (!existsSync(DB_PATH)) throw new Error(`${DB_PATH} saknas – återställ den från db/backup/ eller med node tools/import-content.mjs db/innehall.sql`);
  if (write && backup) backupDb(label);
  const db = new DatabaseSync(DB_PATH, { readOnly: !write });
  if (write) db.exec('PRAGMA foreign_keys = ON');
  return db;
}

// Korta frågefunktioner: all(sql, ...parametrar) ger alla rader, one(...) den första (eller undefined).
export const query = db => ({
  all: (sql, ...p) => db.prepare(sql).all(...p),
  one: (sql, ...p) => db.prepare(sql).get(...p),
});

// Kör fn i en transaktion; vid fel rullas allt tillbaka.
export function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// Stavningsnyckeln (samma regler som den beräknade kolumnen lemma.spelling_key i schema.sql).
export const spellingKey = w =>
  w.replace(/ǫ́/g, 'á').replace(/Ǫ́/g, 'Á').replace(/ǫ/g, 'ö').replace(/Ǫ/g, 'Ö').replace(/ø/g, 'ö').replace(/Ø/g, 'Ö')
    .replace(/ǿ/g, 'æ').replace(/œ/g, 'æ').replace(/Œ/g, 'Æ').replace(/ę/g, 'e').replace(/Ę/g, 'E').replace(/pt/g, 'ft');

// Uppslagsordets nyckel som i glosformatet: huvudord[~homonym].ordklass, mellanslag som _.
export const lemmaKeyOf = row => `${row.headword_norm.replace(/ /g, '_')}${row.sense ? `~${row.sense}` : ''}.${row.pos ?? ''}`;

// Slår upp ett uppslagsord från en nyckel (marr~hav.n, opt.adv …). Stavningsvarianter – både de som
// stavningsnyckeln slår ihop och de som står i lemma_variant – leder till samma uppslagsord.
// Returnerar { id } eller { error } (t.ex. när huvudordet har homonymer men ~namn saknas).
export function findLemma(db, key) {
  const i = key.lastIndexOf('.');
  const [head, sense = null] = (i > 0 ? key.slice(0, i) : key).split('~');
  const pos = i > 0 ? key.slice(i + 1) : null;
  const word = head.replace(/_/g, ' ');
  const sk = spellingKey(word);
  let rows = db.prepare('SELECT id, headword_norm, sense FROM lemma WHERE spelling_key = ? AND pos IS ?').all(sk, pos);
  if (!rows.length)
    rows = db.prepare('SELECT l.id, l.headword_norm, l.sense FROM lemma_variant v JOIN lemma l ON l.id = v.lemma_id WHERE v.spelling_key = ? AND l.pos IS ?').all(sk, pos);
  if (!rows.length) return { error: `okänt uppslagsord ${key}` };
  const homs = rows.filter(r => r.sense);
  if (homs.length && !sense) return { error: `${key}: huvudordet har homonymer – skriv ${homs.map(r => `${head}~${r.sense}.${pos}`).join(' eller ')}` };
  const hit = rows.find(r => (r.sense ?? null) === sense);
  // newSense: alla befintliga har betydelse, så ~sense kan läggas upp som en ny homonym.
  if (!hit) return { error: `${key}: homonymen ~${sense} finns inte (${homs.map(r => r.sense).join(', ') || 'inga homonymer'})`, newSense: !!sense && homs.length === rows.length };
  return { id: hit.id, canonical: hit.headword_norm !== word ? hit.headword_norm : null };
}
