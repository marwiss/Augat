// Bygger den fristående varianten som används när index.html öppnas direkt från disken (file://).
// Där blockerar webbläsare ES-moduler, fetch och WASM-inläsning, så:
//   standalone/app.js  – alla moduler i js/ paketerade till ett vanligt skript (en enkel modulregistrering)
//   standalone/data.js – databasen och sql.js-WASM inbäddade som base64
// Bilder, ljud och typsnitt läses som vanligt från sina mappar. Körs automatiskt av derive.mjs.
//
// Användning: node tools/build-standalone.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { ROOT } from './lib/paths.mjs';
import { APP } from '../js/app-info.js';

const ENTRY = 'js/main.js';
const modules = new Map(); // 'js/views/stanza.js' -> omskriven kod

const resolve = (from, spec) => posix.normalize(posix.join(posix.dirname(from), spec));

function transform(path, src) {
  src = src.replace(/\r\n/g, '\n');
  const exported = [];
  const deps = [];
  // import { a, b as c } from './x.js';   (även över flera rader)
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?/gm, (_, names, spec) => {
    const p = resolve(path, spec);
    deps.push(p);
    return `const {${names.replace(/\s+as\s+/g, ': ')}} = __req(${JSON.stringify(p)});`;
  });
  // import x from './x.js';
  src = src.replace(/^import\s+(\w+)\s+from\s*'([^']+)';?/gm, (_, name, spec) => {
    const p = resolve(path, spec);
    deps.push(p);
    return `const ${name} = __req(${JSON.stringify(p)}).default;`;
  });
  if (/\bimport\(/.test(src)) throw new Error(`${path}: dynamisk import stöds inte i den fristående varianten`);
  src = src.replace(/^export default /gm, '__exp.default = ');
  src = src.replace(/^export (async function|function|const|let) (\w+)/gm, (_, kind, name) => {
    exported.push(name);
    return `${kind} ${name}`;
  });
  if (/^export /m.test(src)) throw new Error(`${path}: exportform som inte stöds`);
  // Getters ger levande bindningar, som för riktiga ES-moduler.
  const getters = exported.map(n => `${JSON.stringify(n)}: { get: () => ${n}, enumerable: true }`).join(', ');
  if (getters) src += `\nObject.defineProperties(__exp, { ${getters} });`;
  return { src, deps };
}

// Modulerna läses i beroendeordning. Paketet kopierar importerade värden när en modul körs, så
// cirkulära importer (som ES-moduler klarar med levande bindningar) skulle ge odefinierade värden här.
function load(path, chain = []) {
  if (chain.includes(path)) throw new Error(`cirkulär import: ${[...chain, path].join(' → ')}`);
  if (modules.has(path)) return;
  const { src, deps } = transform(path, readFileSync(join(ROOT, path), 'utf8'));
  modules.set(path, src);
  for (const d of deps) load(d, [...chain, path]);
}
load(ENTRY);

const defs = [...modules].map(([path, src]) => {
  // Bara startmodulen har await på toppnivå.
  const fn = path === ENTRY ? 'async function' : 'function';
  return `${JSON.stringify(path)}: ${fn} (__exp, __req) {\n${src}\n}`;
});

const app = `// Genererad av tools/build-standalone.mjs – redigera inte. Källkoden finns i js/.
(() => {
'use strict';
const defs = {
${defs.join(',\n')}
};
const cache = {};
function req(path) {
  if (!cache[path]) {
    if (!defs[path]) throw new Error('Modulen saknas i paketet: ' + path);
    const exp = (cache[path] = {});
    const ret = defs[path](exp, req);
    if (ret && ret.catch) ret.catch(e => { console.error(e); throw e; });
  }
  return cache[path];
}
req(${JSON.stringify(ENTRY)});
})();
`;

const b64 = file => readFileSync(join(ROOT, file)).toString('base64');
const data = `// Genererad av tools/build-standalone.mjs – databasen och sql.js-WASM för file://.
globalThis.__EDDA_DATA = {
  db: '${b64(APP.dbFile)}',
  wasm: '${b64('vendor/sql.js/sql-wasm.wasm')}',
};
`;

const out = join(ROOT, 'standalone');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'app.js'), app);
writeFileSync(join(out, 'data.js'), data);
const mb = s => (Buffer.byteLength(s) / 1048576).toFixed(1);
console.log(`Fristående variant: standalone/app.js (${modules.size} moduler, ${mb(app)} MB), standalone/data.js (${mb(data)} MB)`);
