// Lägger upp ett nytt verk i databasen: verket, titeln, en grupp som omfattar alla strofer och stroferna.
// Användning: node tools/add-work.mjs <id> --stanzas <antal> --title "<titel>" [--parent poetiska-eddan]
//             [--meter fornyrðislag] [--lang non]
// Gruppindelning, texter på fler språk, källor och blad läggs sedan till i respektive tabell
// (stanza_group, work_text, source, source_layer, folio_range …).
import { openDb, transaction } from './lib/content-db.mjs';
import { args, option } from './lib/cli.mjs';

const id = args[0];
const count = Number(option('--stanzas'));
const title = option('--title');
if (!id || id.startsWith('--') || !count || !title) {
  console.error('Användning: node tools/add-work.mjs <id> --stanzas <antal> --title "<titel>" [--parent <samling>] [--meter <versmått>] [--lang non]');
  process.exit(1);
}

const db = openDb({ write: true, label: `fore-add-work-${id}` });
transaction(db, () => {
  const parent = option('--parent', db.prepare('SELECT parent_id FROM work WHERE parent_id IS NOT NULL LIMIT 1').get()?.parent_id ?? null);
  const sort = (db.prepare('SELECT max(sort) AS s FROM work WHERE parent_id IS ?').get(parent).s ?? 0) + 1;
  db.prepare('INSERT INTO work (id, parent_id, sort, lang, stanza_count, meter) VALUES (?, ?, ?, ?, ?, ?)').run(id, parent, sort, option('--lang', 'non'), count, option('--meter'));
  db.prepare("INSERT INTO work_text (work_id, lang, title) VALUES (?, 'sv', ?)").run(id, title);
  const group = `${id}/hela`;
  db.prepare('INSERT INTO stanza_group (id, work_id, sort, first_stanza, last_stanza) VALUES (?, ?, 1, 1, ?)').run(group, id, count);
  db.prepare("INSERT INTO group_text (group_id, lang, title) VALUES (?, 'sv', ?)").run(group, title);
  const ins = db.prepare('INSERT INTO stanza (work_id, number, group_id) VALUES (?, ?, ?)');
  for (let n = 1; n <= count; n++) ins.run(id, n, group);
});
db.close();
console.log(`Lade upp ${id} med ${count} strofer. Nästa steg: källor (tabellerna source, source_layer, source_map), node tools/parse-sources.mjs, node tools/suggest-gloss.mjs --work ${id} …`);
