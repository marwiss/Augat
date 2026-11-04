// Tester för de delade modulerna och för databasen. Kör: node --test tools/test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { fold } from '../js/fold.js';
import { toRunes, toShortTwig, toElderFuthark } from '../js/runes.js';
import { historicalLines, oswKey } from './lib/historical.mjs';
import { toIpa, respellNorse } from '../js/ipa.js';
import { speechPlan } from '../js/tts.js';
import { matchToken } from '../js/match.js';
import { describeMorph } from '../js/grammar.js';
import { t, useTexts } from '../js/i18n.js';
import { APP } from '../js/app-info.js';
import { meterOf, scanAlliteration } from '../js/meter.js';
import { tokenize, parseStanzas } from './lib/content-formats.mjs';
import { findLemma, spellingKey, DB_PATH } from './lib/content-db.mjs';
import { rebreakDipl } from './lib/linebreak.mjs';
import { inflectSwedish } from './lib/sv-inflect.mjs';
import { inflectDanish } from './lib/da-inflect.mjs';
import { inflectNorwegian } from './lib/no-inflect.mjs';
import { inflectEnglish } from './lib/en-inflect.mjs';
import { inflectFaroese } from './lib/fo-inflect.mjs';
import { tmpdir } from 'node:os';
import { reconstructLines, oldEnglishLines } from './lib/reconstruct.mjs';

test('fold: diakritik, þ/ð och medeltida tecken viks', () => {
  assert.equal(fold('Þǫrf'), 'thorf');
  assert.equal(fold('þörf'), 'thorf');
  assert.equal(fold('Gáttir allar,'), 'gattir allar');
  assert.equal(fold('ſcylı'), 'scyli');
  assert.equal(fold('maðr'), 'madr');
  assert.equal(fold('kärlek'), 'karlek');
});

test('runor: yngre futhark med ᛦ för ändelse-r och ingen dubbelteckning', () => {
  assert.equal(toRunes('Gáttir allar'), 'ᚴᛅᛏᛁᛦ᛫ᛅᛚᛅᛦ');
  assert.equal(toRunes('Deyr fé'), 'ᛏᛁᚢᛦ᛫ᚠᛁ');
});

test('IPA: lång vokal, dubbelkonsonant, þ och diftong', () => {
  assert.equal(toIpa('Gáttir allar'), '[ˈgaːtːir ˈalːar]');
  assert.match(toIpa('þeim'), /θei̯m/);
  assert.equal(respellNorse('Þagalt'), 'tagalt');
});

test('uppläsning: röst och textförberedelse per lager', () => {
  const norse = speechPlan('non', 'norm', 'Deyr fé,\ndeyja frændr');
  assert.deepEqual([norse.voice, norse.bcp47, norse.text], ['is', 'is-IS', 'Deyr fé, deyja frændr']);
  assert.equal(speechPlan('sv', 'lines', 'Boskap dör ¦ not\n[fränder] dör').text, 'Boskap dör, fränder dör');
  assert.equal(speechPlan('sv', 'explain', 'En mening\nsom fortsätter.').text, 'En mening som fortsätter.');
  assert.equal(speechPlan('en-old', 'old', 'Swylteþ feoh').voice, 'en-gb');
  assert.equal(speechPlan('xx', 'old', 'text'), null);
  // Den fristående varianten är ett vanligt skript: import.meta skulle stoppa hela appen.
  assert.doesNotMatch(readFileSync(join(ROOT, 'js', 'espeak.js'), 'utf8').replace(/\/\/.*$/gm, ''), /import\.meta/);
});

// Gränssnittstexterna (för describeMorph m.fl.) ur databasen, som i appen.
const uiTexts = lang => new Map(new DatabaseSync(DB_PATH, { readOnly: true }).prepare('SELECT key, text FROM ui_text WHERE lang = ?').all(lang).map(r => [r.key, r.text]));
useTexts('sv', null, uiTexts('sv'));

test('gränssnittstexter: platshållare, appens namn och pluralformer per språk', () => {
  assert.equal(t('common.stanzas', { n: 1 }), '1 strof');
  assert.equal(t('common.stanzas', { n: 3 }), '3 strofer');
  assert.ok(t('sources.licenseTitle').includes(APP.name));
  useTexts('is', uiTexts('is'), uiTexts('sv'));
  assert.equal(t('register.occ', { n: 21, s: 21 }), 'Dæmi (21 í 21 erindi)'); // isländska: 21 tar singular
  assert.equal(t('register.occ', { n: 5, s: 5 }), 'Dæmi (5 í 5 erindum)');
  useTexts('sv', null, uiTexts('sv'));
});

test('morfologi beskrivs på svenska', () => {
  assert.deepEqual(describeMorph('pres.ind.3sg.mp'), ['presens', 'indikativ', '3:e person singular', 'mediopassiv']);
  assert.deepEqual(describeMorph('f.pl.nom'), ['femininum', 'plural', 'nominativ']);
  assert.deepEqual(describeMorph(null), []);
});

test('tokenisering: skiljetecken följer med ordet, fristående tankstreck är inga ord', () => {
  const t = tokenize('mey né manns konu –');
  assert.equal(t.length, 4);
  assert.equal(tokenize('„Auk nær aftni')[0].bare, 'Auk');
});

test('ordmatchning mellan lager', () => {
  const tokens = [
    { norm: 'Elds', gloss: { sv: 'eld' } },
    { norm: 'er', gloss: { sv: 'är' } },
    { norm: 'þörf', gloss: { sv: 'behov' } },
  ];
  assert.equal(matchToken(tokens, 'þꜹrꝼ', 'non', 1).norm, 'þörf'); // manuskript
  assert.equal(matchToken(tokens, 'þǫrf', 'non', 1).norm, 'þörf'); // Finnur Jónsson
  assert.equal(matchToken(tokens, 'Eld', 'sv', 0).norm, 'Elds'); // översättning
  assert.equal(matchToken(tokens, 'katt', 'sv', 0.5), null);
});

test('versmått och stavrim', () => {
  const hav = 'ljóðaháttr;81-83:málaháttr;85-88,90:fornyrðislag';
  assert.equal(meterOf(hav, 1), 'ljóðaháttr');
  assert.equal(meterOf(hav, 82), 'málaháttr');
  assert.equal(meterOf(hav, 86), 'fornyrðislag');
  assert.equal(meterOf(hav, 90), 'fornyrðislag');
  assert.equal(meterOf('fornyrðislag', 12), 'fornyrðislag');
  const lines = [
    { tokens: [{ norm: 'Deyr', lemma_pos: 'v' }, { norm: 'fé', lemma_pos: 'n' }] },
    { tokens: [{ norm: 'deyja', lemma_pos: 'v' }, { norm: 'frændr', lemma_pos: 'n' }] },
  ];
  const { marks } = scanAlliteration(lines, 'ljóðaháttr');
  assert.equal(marks[0][0], 'd');
  assert.equal(marks[0][1], 'f');
});

test('rekonstruktioner', () => {
  assert.equal(reconstructLines(['Deyr fé'], 'sv-old'), 'Dør fe');
  assert.equal(reconstructLines(['hringr'], 'no-old'), 'ringr');
  assert.equal(reconstructLines(['hveim'], 'no-old'), 'hveim');
  const oe = new Map([['maðr.n', 'mann']]);
  assert.equal(oldEnglishLines([{ tokens: [{ lemmaKey: 'maðr.n', gloss: 'man' }, { lemmaKey: 'x.n', gloss: 'thing' }] }], oe), 'mann [thing]');
});

const dbPath = DB_PATH;
test('databasen: alla strofer har kärnlagren', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const n = db.prepare("SELECT count(*) AS n FROM stanza WHERE work_id = 'havamal'").get().n;
  assert.equal(n, 164);
  for (const [lang, layer] of [['non', 'norm'], ['non', 'dipl'], ['is', 'modern'], ['sv', 'literal'], ['en', 'explain'], ['sv', 'wfw']]) {
    const c = db.prepare(
      `SELECT count(DISTINCT stanza_id) AS n FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id WHERE s.work_id = 'havamal' AND lang = ? AND layer = ?`,
    ).get(lang, layer).n;
    assert.equal(c, 164, `${lang}/${layer}`);
  }
  const orphanTokens = db.prepare('SELECT count(*) AS n FROM token WHERE lemma_id IS NULL').get().n;
  assert.equal(orphanTokens, 0);
  const ftsOk = db.prepare("SELECT count(*) AS n FROM search_fts WHERE text_folded MATCH 'thorf'").get().n;
  assert.ok(ftsOk > 0);
});

test('databasen: Völuspá har samma lager som Hávamál', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  assert.equal(db.prepare("SELECT count(*) AS n FROM stanza WHERE work_id = 'voluspa'").get().n, 66);
  const covered = db.prepare(
    `SELECT count(DISTINCT stanza_id) AS n FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id WHERE s.work_id = 'voluspa' AND lang = ? AND layer = ?`,
  );
  const layers = [['non', 'norm'], ['is', 'modern'], ['is', 'explain'], ['fo', 'literal'], ['fo', 'explain']];
  for (const lang of ['sv', 'da', 'no', 'en']) layers.push([lang, 'wfw'], [lang, 'literal'], [lang, 'explain']);
  for (const lang of ['sv', 'da', 'no', 'en', 'fo']) layers.push([lang, 'lines']);
  for (const lang of ['sv', 'da', 'no', 'en', 'is', 'fo']) layers.push([lang, 'textnote']);
  for (const [lang, layer] of layers) assert.equal(covered.get(lang, layer).n, 66, `${lang}/${layer}`);
  // Diplomatarisk text finns för alla strofer utom de tre som bara står i Hauksbók.
  assert.equal(covered.get('non', 'dipl').n, 63);
  // Bladen 1r–2v är kopplade, och 3r delas med Hávamál.
  const f = db.prepare("SELECT DISTINCT f.name FROM stanza s JOIN folio f ON f.id = s.folio_id WHERE s.work_id = 'voluspa' AND f.manuscript_id = 'GKS2365' ORDER BY f.sort").all().map(r => r.name);
  assert.deepEqual(f, ['1r', '1v', '2r', '2v', '3r']);
  // Översättarens namn hämtas per verk.
  const credit = db.prepare(
    `SELECT DISTINCT src.short FROM stanza_text t JOIN stanza s ON s.id = t.stanza_id JOIN source src ON src.id = t.source_id
     WHERE s.work_id = 'voluspa' AND t.lang = 'da' AND t.layer = 'classic'`,
  ).all().map(r => r.short);
  assert.deepEqual(credit.sort(), ['Gjellerup 1895', 'Olaf Hansen 1911']);
});

test('databasen: alla manuskriptblad har foto och textyta', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const inside = (a, b) => a >= 0 && b <= 1 && b > a;
  for (const f of db.prepare('SELECT * FROM folio').all()) {
    assert.ok(existsSync(join(ROOT, f.image_path)), `${f.image_path} saknas`);
    assert.ok(f.photo != null, `${f.name}: bildnummer saknas`);
    assert.ok(inside(f.text_x, f.text_x + f.text_w) && inside(f.text_y, f.text_y + f.text_h), `${f.name}: textytan ligger utanför bilden`);
  }
  // Strofernas markeringar ligger inom sitt blads textyta.
  const regions = db.prepare('SELECT f.name, r.y, r.h, f.text_y, f.text_h FROM stanza_region r JOIN folio f ON f.id = r.folio_id').all();
  assert.ok(regions.length > 0);
  for (const r of regions) assert.ok(r.y >= r.text_y - 1e-9 && r.y + r.h <= r.text_y + r.text_h + 1e-9, r.name);
  // Fotona anger källa och villkor, på alla gränssnittsspråk.
  const ms = db.prepare("SELECT src.license, src.url FROM manuscript m JOIN source src ON src.id = m.source_id WHERE m.id = 'GKS2365'").get();
  assert.ok(ms.license && ms.url.startsWith('https://handrit.is/'));
  assert.equal(db.prepare("SELECT count(*) AS n FROM ui_text WHERE key = 'license.handritFree'").get().n, db.prepare('SELECT count(*) AS n FROM ui_language').get().n);
});

test('databasen: strofer utanför Codex Regius visas ur en annan handskrift', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const rows = db.prepare(
    `SELECT s.number, m.shelfmark, f.name AS folio, fe.name AS folio_end FROM stanza s
     JOIN folio f ON f.id = s.folio_id LEFT JOIN folio fe ON fe.id = s.folio_end_id JOIN manuscript m ON m.id = f.manuscript_id
     WHERE s.work_id = 'sigrdrifumal' AND s.number >= 29 ORDER BY s.number`,
  ).all();
  assert.deepEqual(rows.map(r => r.number), [29, 30, 31, 32, 33, 34, 35, 36, 37]);
  assert.equal(rows[0].shelfmark, 'GKS 2365 4to');
  assert.ok(rows.slice(1).every(r => r.shelfmark === 'AM 738 4to'));
  // Strof 35 fortsätter på nästa sida och har en markering på vardera.
  const s35 = rows.find(r => r.number === 35);
  assert.deepEqual([s35.folio, s35.folio_end], ['16r', '16v']);
  assert.equal(db.prepare(
    "SELECT count(*) AS n FROM stanza_region r JOIN stanza s ON s.id = r.stanza_id WHERE s.work_id = 'sigrdrifumal' AND s.number = 35",
  ).get().n, 2);
  // Völuspá-stroferna som bara finns i Hauksbók.
  const hauk = db.prepare(
    `SELECT s.number, f.name FROM stanza s JOIN folio f ON f.id = s.folio_id
     WHERE s.work_id = 'voluspa' AND f.manuscript_id = 'AM544' ORDER BY s.number`,
  ).all().map(r => `${r.number}:${r.name}`);
  assert.deepEqual(hauk, ['34:20v', '54:21r', '65:21r']);
  // Alla strofer i biblioteket har nu en bild.
  assert.equal(db.prepare('SELECT count(*) AS n FROM stanza WHERE folio_id IS NULL').get().n, 0);
});

test('runor: kortkvistrunor och äldre futhark', () => {
  assert.equal(toShortTwig('stæin'), 'ᛌᛐᛆᛁᚿ');
  assert.equal(toShortTwig('domʀ'), 'ᛐᚭᛙᛧ');
  assert.equal(toElderFuthark('ek fehu'), 'ᛖᚲ᛬ᚠᛖᚺᚢ');
  assert.equal(toElderFuthark('gangan'), 'ᚷᚨᛜᚨᚾ');
});

test('historiska språkformer: belagda former, stambyte och regler', () => {
  const ctx = {
    info: lemma => ({ ek: { osw: 'iak', ogt: 'iak' }, gestr: { osw: 'gæster', pgmc: 'gastiz', pn: 'gastiʀ' } })[lemma] ?? null,
    soederwall: new Set([oswKey('gæster')]),
    rundata: new Map([['steinn', 'stæinn']]),
  };
  const line = [[
    { norm: 'ek', lemma: 'ek', pos: 'pron', morph: '1sg.nom', key: 'ek.pron' },
    { norm: 'gesti', lemma: 'gestr', pos: 'n', morph: 'm.sg.dat', key: 'gestr.n' },
    { norm: 'steinn', lemma: 'steinn', pos: 'n', morph: 'm.sg.nom', key: 'steinn.n' },
  ]];
  const sv = historicalLines(line, 'sv-old', ctx);
  assert.equal(sv.text, 'iak gesti sten');
  assert.equal(sv.forms.get('gestr.n').source, 'Söderwall');
  assert.equal(historicalLines(line, 'svr-old', ctx).text.split(' ')[2], 'stæinn');
  assert.equal(historicalLines(line, 'gut-old', ctx).text.split(' ')[2], 'stainn');
  assert.equal(historicalLines(line, 'urn-old', ctx).text.split(' ').slice(0, 2).join(' '), 'ek gastē');
});

test('radbrytning av diplomatarisk text efter versraderna', () => {
  const norm = ['Gáttir allar', 'áðr gangi fram', '(of skoðask skyli)'].join('\n');
  assert.equal(rebreakDipl('Gattır allar aþr gangı ꝼram v{m} ſcoðaz ſcylı', norm), ['Gattır allar', 'aþr gangı ꝼram', 'v{m} ſcoðaz ſcylı'].join('\n'));
  // En rad som handskriften förkortar bort hoppas över.
  const out = rebreakDipl('Deẏ́r ꝼę ð. ꝼ. ec veıt eɪɴ', ['Dęyr fé,', 'dęyja frændr,', 'dęyr sjalfr hit sama;', 'ek vęit ęinn'].join('\n'));
  assert.equal(out, ['Deẏ́r ꝼę', 'ð. ꝼ.', 'ec veıt eɪɴ'].join('\n'));
});

test('blockformat för indata (ny dikts text till suggest-gloss)', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'block-')), 'text.stanzas.txt');
  writeFileSync(f, ['# kommentar', '§ 1', 'Ráð þú mér nú, Frigg,', 'alls mik fara tíðir', '', '§ 2', 'Heima letja', ''].join('\n'));
  assert.deepEqual(parseStanzas(f), [{ stanza: 1, text: 'Ráð þú mér nú, Frigg,\nalls mik fara tíðir' }, { stanza: 2, text: 'Heima letja' }]);
});

// En tom databas direkt ur schemat, för att pröva reglerna för uppslagsord.
function schemaDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(join(ROOT, 'tools', 'schema.sql'), 'utf8'));
  return db;
}

test('databasens regler: samma ord med olika stavning blir inte två uppslagsord', () => {
  const db = schemaDb();
  const ins = db.prepare('INSERT INTO lemma (headword_norm, pos) VALUES (?, ?)');
  ins.run('oft', 'adv');
  assert.equal(spellingKey('ǫnd'), 'önd');
  assert.equal(db.prepare("SELECT spelling_key FROM lemma WHERE headword_norm = 'oft'").get().spelling_key, 'oft');
  // opt/oft, ǫnd/önd, ę/e och œ/æ är samma ord
  assert.throws(() => ins.run('opt', 'adv'), /UNIQUE/);
  ins.run('önd', 'n');
  assert.throws(() => ins.run('ǫnd', 'n'), /UNIQUE/);
  ins.run('ǫnd', 'v'); // annan ordklass är ett annat ord
  // en registrerad stavningsvariant kan inte bli ett eget uppslagsord, och tvärtom
  const hve = Number(ins.run('hvé', 'adv').lastInsertRowid);
  db.prepare("INSERT INTO lemma_variant (lemma_id, variant) VALUES (?, 'hvi')").run(hve);
  assert.throws(() => ins.run('hvi', 'adv'), /stavningsvariant/);
  assert.throws(() => db.prepare("INSERT INTO lemma_variant (lemma_id, variant) VALUES (?, 'oft')").run(hve), /stavningsvarianter|UNIQUE/);
  // uppslagningen följer stavningsnyckeln och variantregistret
  assert.equal(findLemma(db, 'opt.adv').id, findLemma(db, 'oft.adv').id);
  assert.equal(findLemma(db, 'hvi.adv').id, hve);
});

test('databasens regler: homonymer märks alla eller inga', () => {
  const db = schemaDb();
  const ins = db.prepare('INSERT INTO lemma (headword_norm, pos, sense, homonym) VALUES (?, ?, ?, ?)');
  ins.run('marr', 'n', null, null);
  // ett omärkt uppslagsord kan inte få en märkt homonym bredvid sig …
  assert.throws(() => ins.run('marr', 'n', 'häst', 2), /homonymer/);
  // … men när det märks går det
  db.prepare("UPDATE lemma SET sense = 'hav', homonym = 1 WHERE headword_norm = 'marr'").run();
  ins.run('marr', 'n', 'häst', 2);
  assert.throws(() => ins.run('marr', 'n', null, null), /homonymer/);
  assert.throws(() => ins.run('marr', 'n', 'sjö', 2), /UNIQUE/); // numret måste vara unikt
  assert.throws(() => ins.run('marr', 'n', 'sjö', null), /CHECK/); // sense och nummer hör ihop
  assert.match(findLemma(db, 'marr.n').error, /marr~hav\.n eller marr~häst\.n/);
  assert.ok(findLemma(db, 'marr~häst.n').id);
});

test('databasen: homonymer är olika uppslagsord med egna ordboksuppgifter', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const marr = db.prepare("SELECT sense, homonym FROM lemma WHERE headword_norm = 'marr' ORDER BY homonym").all().map(r => `${r.sense}${r.homonym}`);
  assert.deepEqual(marr, ['hav1', 'häst2']);
  // havet i Hávamál 62 och hästen i Hávamál 83 får var sin färöiska glosa och var sitt släktord
  const gloss = (n, lang) => db.prepare(
    `SELECT g.gloss FROM token t JOIN line l ON l.id = t.line_id JOIN stanza s ON s.id = l.stanza_id JOIN token_gloss g ON g.token_id = t.id
     WHERE s.work_id = 'havamal' AND s.number = ? AND t.norm = 'mar' AND g.lang = ?`).get(n, lang).gloss;
  assert.equal(gloss(83, 'fo'), 'hestur');
  assert.notEqual(gloss(62, 'fo'), 'hestur');
  assert.equal(gloss(83, 'sv-ety'), 'mär');
  assert.notEqual(gloss(62, 'sv-ety'), 'mär');
  // registret kopplar Oden till Hár~oden och dvärgarna till Hár~dvärg
  const ent = db.prepare("SELECT el.entity_id, le.sense FROM entity_lemma el JOIN lemma le ON le.id = el.lemma_id WHERE le.headword_norm = 'Hár' ORDER BY 1").all().map(r => `${r.entity_id}:${r.sense}`);
  assert.deepEqual(ent, ['dvargar:dvärg', 'oden:oden']);
  // flerordsuppslag (sá_er) kopplas till sina lexikonrader
  assert.ok(db.prepare("SELECT count(*) AS n FROM lemma_cognate c JOIN lemma le ON le.id = c.lemma_id WHERE le.headword_norm = 'sá er' AND c.word IS NOT NULL").get().n > 0);
});

test('databasen: ordboken och omkvädena är fullständiga och konsekventa', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  // varje uppslagsord har en rad per släktordsspråk och en färöisk glosa
  for (const lang of ['sv', 'da', 'no', 'en', 'fo'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM lemma le WHERE NOT EXISTS (SELECT 1 FROM lemma_cognate c WHERE c.lemma_id = le.id AND c.lang = ?)').get(lang).n, 0, `släktord ${lang}`);
  assert.equal(db.prepare("SELECT count(*) AS n FROM lemma le WHERE NOT EXISTS (SELECT 1 FROM lemma_gloss g WHERE g.lemma_id = le.id AND g.lang = 'fo')").get().n, 0);
  // omkvädesrader är lika i alla förekomster (text och glosor)
  const diff = db.prepare(
    `SELECT l.refrain_id, l.refrain_line, count(DISTINCT l.norm || (SELECT group_concat(g.gloss, ' ') FROM token t JOIN token_gloss g ON g.token_id = t.id AND g.lang = 'sv' WHERE t.line_id = l.id)) AS n
     FROM line l WHERE l.refrain_id IS NOT NULL GROUP BY l.refrain_id, l.refrain_line HAVING n > 1`).all();
  assert.deepEqual(diff, []);
  assert.ok(db.prepare('SELECT count(*) AS n FROM line WHERE refrain_id IS NOT NULL').get().n >= 30);
  // inga främmande nycklar pekar fel
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});

test('databasen: sammansatta ord förklaras del för del', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const parts = word => db.prepare(
    `SELECT p.form, p.morph, pl.headword_norm AS part, pl.sense FROM lemma_part p JOIN lemma le ON le.id = p.lemma_id
     JOIN lemma pl ON pl.id = p.part_lemma_id WHERE le.headword_norm = ? ORDER BY p.part_no`).all(word).map(r => `${r.form}:${r.part}${r.sense ? '~' + r.sense : ''}:${r.morph}`);
  assert.deepEqual(parts('bróðurbani'), ['bróður:bróðir:m.sg.gen', 'bani:bani:stam']);
  assert.deepEqual(parts('ragnarök'), ['ragna:regin:n.pl.gen', 'rök:rök:stam']);
  assert.deepEqual(parts('heiðvanr'), ['heið:heið:stam', 'vanr:vanr~van:stam']); // homonymen vanr 'van vid'
  assert.ok(db.prepare('SELECT count(DISTINCT lemma_id) AS n FROM lemma_part').get().n >= 200);
  // varje del har grundbetydelse och släktordsrader, så att den kan förklaras för sig
  assert.equal(db.prepare(
    `SELECT count(*) AS n FROM (SELECT DISTINCT part_lemma_id AS id FROM lemma_part) p
     WHERE NOT EXISTS (SELECT 1 FROM lemma_translation t WHERE t.lemma_id = p.id AND t.lang = 'sv')`).get().n, 0);
  // etymologiskt ord för ord: ett sammansatt ord utan eget släktord får delarnas släktord
  const ety = db.prepare(
    `SELECT g.gloss FROM token t JOIN lemma le ON le.id = t.lemma_id JOIN token_gloss g ON g.token_id = t.id AND g.lang = 'sv-ety'
     WHERE le.headword_norm = 'aldrnari'`).get();
  assert.equal(ety.gloss, 'ålder-nära');
});

test('databasen: äldre släktord där det inte finns något i dag', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const hist = (word, lang) => db.prepare(
    `SELECT c.word, c.hist_word, c.hist_period, c.hist_source FROM lemma_cognate c JOIN lemma le ON le.id = c.lemma_id
     WHERE le.headword_norm = ? AND c.lang = ? AND le.sense IS NOT 'bära'`).get(word, lang);
  assert.deepEqual({ ...hist('sax', 'en') }, { word: null, hist_word: 'seax', hist_period: 'old', hist_source: 'AI-utkast' });
  assert.equal(hist('vinr', 'en').hist_word, 'wine'); // Wiktionary: fe. wine
  // ett äldre släktord anges bara när det inte finns något i dag, och alltid med tid
  assert.equal(db.prepare('SELECT count(*) AS n FROM lemma_cognate WHERE hist_word IS NOT NULL AND word IS NOT NULL').get().n, 0);
  assert.ok(db.prepare('SELECT count(*) AS n FROM lemma_cognate WHERE hist_word IS NOT NULL').get().n >= 150);
  // i det etymologiska lagret visas det äldre släktordet med †
  const g = db.prepare(
    `SELECT g.gloss FROM token t JOIN lemma le ON le.id = t.lemma_id JOIN token_gloss g ON g.token_id = t.id AND g.lang = 'en-ety'
     WHERE le.headword_norm = 'sax' LIMIT 1`).get();
  assert.equal(g.gloss, '†seax');
});

test('fornisländsk böjning: substantiv, adjektiv och verb ur Zoëgas uppgifter', async () => {
  const { inflectLemma } = await import('./lib/non-inflect.mjs');
  const forms = (hw, pos, zoega) => inflectLemma({ headword: hw, pos, zoega }).forms;
  const dagr = forms('dagr', 'n', '(gen. dags, dat. degi; pl. dagar), m. day');
  assert.deepEqual([dagr['sg|2'], dagr['pl|0'], dagr['pl|2']], ['degi', 'dagar', 'dögum']);
  const gjof = forms('gjöf', 'n', '(gen. gjafar, pl. gjafar and gjafir), f. gift');
  assert.deepEqual([gjof['sg|3'], gjof['pl|0']], ['gjafar', 'gjafar']);
  const fagr = forms('fagr', 'a', '(fögr, fagrt; comp. fegri), a. fair');
  assert.deepEqual([fagr['sg.f|0'], fagr['sg.n|0'], fagr['sg.f|2']], ['fögr', 'fagrt', 'fagri']);
  const ganga = forms('ganga', 'v', '(geng; gekk, gengum; genginn), v. to walk');
  assert.deepEqual([ganga['pres|0'], ganga['pres|3'], ganga['pret|0'], ganga['pret|5']], ['geng', 'göngum', 'gekk', 'gengu']);
  const kalla = forms('kalla', 'v', '(að), v. to call');
  assert.equal(kalla['pret|2'], 'kallaði');
  // belagda former går före de bildade
  const r = inflectLemma({ headword: 'dagr', pos: 'n', zoega: null, attested: [{ morph: 'm.sg.dat', form: 'dagi' }] });
  assert.equal(r.forms['sg|2'], 'dagi');
  assert.ok(r.attested.has('sg|2'));
});

test('databasen: alla böjliga uppslagsord har böjning', { skip: !existsSync(dbPath) && 'databasen saknas' }, () => {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const missing = db.prepare(
    `SELECT headword_norm FROM lemma le WHERE pos IN ('n', 'a', 'v') AND headword_norm NOT LIKE '% %'
     AND NOT EXISTS (SELECT 1 FROM inflection i WHERE i.lemma_id = le.id)`,
  ).all().map(r => r.headword_norm);
  assert.deepEqual(missing, []);
  db.close();
});

test('böjning av svenska släktord efter fornisländsk morfologi', () => {
  assert.equal(inflectSwedish('komma', 'v', 'pp.m.sg.nom', 'koma', 'kominn'), 'kommen');
  assert.equal(inflectSwedish('fara', 'v', 'pp.n.sg', 'fara', 'farit'), 'farit');
  assert.equal(inflectSwedish('tycka', 'v', 'pret.ind.1sg.mp', 'þykkja', 'þóttumk'), 'tycktes');
  assert.equal(inflectSwedish('gånga', 'v', 'pres.konj.3sg', 'ganga', 'gangi'), 'gånge');
  assert.equal(inflectSwedish('skåda', 'v', 'pres.ind.3sg', 'skoða', 'skoðar'), 'skådar');
  assert.equal(inflectSwedish('gäst', 'n', 'm.pl.nom', 'gestr'), 'gäster');
  assert.equal(inflectSwedish('jag', 'pron', '1sg.dat', 'ek'), 'mig');
  assert.equal(inflectSwedish('god', 'a', 'komp', 'góðr'), 'bättre');
});

test('böjning av danska släktord efter fornisländsk morfologi', () => {
  assert.equal(inflectDanish('gat', 'n', 'f.pl.nom', 'gátt'), 'gatter');
  assert.equal(inflectDanish('al', 'a', 'f.pl.nom', 'allr'), 'alle');
  assert.equal(inflectDanish('komme', 'v', 'pp.m.sg.nom', 'koma'), 'kommet');
  assert.equal(inflectDanish('skue', 'v', 'pres.ind.3sg.mp', 'skoða'), 'skues');
  assert.equal(inflectDanish('tykkes', 'v', 'pres.ind.3sg', 'þykkja'), 'tykkes');
  assert.equal(inflectDanish('gæst', 'n', 'm.pl.nom', 'gestr'), 'gæster');
  assert.equal(inflectDanish('jeg', 'pron', '1sg.dat', 'ek'), 'mig');
  assert.equal(inflectDanish('god', 'a', 'komp', 'góðr'), 'bedre');
});

test('böjning av norska släktord efter fornisländsk morfologi', () => {
  assert.equal(inflectNorwegian('gått', 'n', 'f.pl.nom', 'gátt'), 'gåtter');
  assert.equal(inflectNorwegian('giver', 'n', 'm.pl.nom', 'gefandi'), 'givere');
  assert.equal(inflectNorwegian('skode', 'v', 'pres.ind.3sg.mp', 'skoða'), 'skodes');
  assert.equal(inflectNorwegian('verte', 'v', 'pret.ind.1sg', 'verða'), 'vart');
  assert.equal(inflectNorwegian('jeg', 'pron', '1sg.dat', 'ek'), 'meg');
  assert.equal(inflectNorwegian('god', 'a', 'komp', 'góðr'), 'bedre');
});

test('böjning av engelska släktord efter fornisländsk morfologi', () => {
  assert.equal(inflectEnglish('gate', 'n', 'f.pl.nom'), 'gates');
  assert.equal(inflectEnglish('wit', 'v', 'pres.ind.1sg'), 'wot');
  assert.equal(inflectEnglish('come', 'v', 'pp.m.sg.nom'), 'come');
  assert.equal(inflectEnglish('man', 'n', 'm.sg.gen'), 'man’s');
  assert.equal(inflectEnglish('I', 'pron', '1sg.dat'), 'me');
  assert.equal(inflectEnglish('good', 'a', 'komp'), 'better');
});

test('böjning av färöiska släktord efter fornisländsk morfologi', () => {
  assert.equal(inflectFaroese('gátt', 'n', 'f.pl.nom', 'gátt', 'gáttir'), 'gáttir');
  assert.equal(inflectFaroese('koma', 'v', 'pp.m.sg.nom', 'koma', 'kominn'), 'komin');
  assert.equal(inflectFaroese('vita', 'v', 'pres.ind.1sg', 'vita', 'veit'), 'veit');
  assert.equal(inflectFaroese('maður', 'n', 'm.sg.gen', 'maðr', 'manns'), 'mans');
  assert.equal(inflectFaroese('skoða', 'v', 'inf.mp', 'skoða', 'skoðask'), 'skoðast');
  assert.equal(inflectFaroese('góður', 'a', 'komp', 'góðr'), 'betri');
});

test('svenskt neutrum av släktord', () => {
  assert.equal(inflectSwedish('god', 'a', 'n.sg.nom.st', 'góðr'), 'gott');
  assert.equal(inflectSwedish('liten', 'a', 'n.sg.nom.st', 'lítill'), 'litet');
  assert.equal(inflectSwedish('hård', 'a', 'n.sg.nom.st', 'harðr'), 'hårt');
});

test('zip-skrivare och zip-läsare för inspelningar', async () => {
  const { makeZip } = await import('../js/zip.js');
  const { readZip } = await import('./lib/zip.mjs');
  const a = new TextEncoder().encode('hej');
  const b = new Uint8Array([0, 1, 2, 255]);
  const out = readZip(Buffer.from(makeZip([{ name: '001.non.norm.webm', data: a }, { name: 'inspelningar.tsv', data: b }])));
  assert.deepEqual(out.map(e => e.name), ['001.non.norm.webm', 'inspelningar.tsv']);
  assert.equal(Buffer.from(out[0].data).toString(), 'hej');
  assert.deepEqual([...out[1].data], [0, 1, 2, 255]);
});

test('TSV-fält i granskningsfilerna: escape och tolkning', async () => {
  const { tsvEscape, tsvUnescape, parseTsv } = await import('../js/tsv.js');
  const s = 'rad 1\nrad 2 med \\n bokstavligt\tflik';
  assert.equal(tsvUnescape(tsvEscape(s)), s.replace('\t', ' '));
  const rows = parseTsv('\uFEFFlang\tstanza\tsuggestion\r\nsv\t3\ta\\nb\r\n\r\n');
  assert.deepEqual(rows, [{ lang: 'sv', stanza: '3', suggestion: 'a\nb' }]);
});

test('service workern förcachar alla moduler och stilmallar', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const walk = d => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const missing = [...walk('js'), ...walk('css'), ...walk('icons')].filter(f => /\.(js|css|png)$/.test(f) && !sw.includes(`'${f}'`));
  assert.deepEqual(missing, []);
  // sw.js är ett klassiskt skript med egna kopior av appens kortnamn och databasens sökväg.
  const { APP } = await import('../js/app-info.js');
  assert.match(sw, new RegExp(`const CACHE = '${APP.slug}-v\\d+'`));
  assert.ok(sw.includes(`'${APP.dbFile}'`), 'databasens sökväg i sw.js');
  assert.ok(existsSync(join(ROOT, APP.dbFile)), 'databasen finns');
  assert.equal(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version, APP.version, 'versionen i package.json och app-info.js');
});
