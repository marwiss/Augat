// Lägger in talsyntesen espeak-ng (Emscripten-porten @echogarden/espeak-ng-emscripten, GPL-3.0) i
// vendor/espeak-ng/, med bara de språkdata som appen använder. Paketet innehåller data för alla
// språk (24 MB); här behålls fonemdata och ordlistor för isländska, svenska, norska, danska och engelska
// (ca 1,2 MB). Den färöiska ordlistan (5,7 MB) blir en egen fil som hämtas först när färöiska läses upp.
//
// Skriptet läser paketets filer som data och kör inget av dem. Det ändrar bara paketets fillista
// (loadPackage-anropet i espeak-ng.js) så att den stämmer med det nya, mindre datapaketet.
//
// Användning: node tools/vendor-espeak.mjs <uppackat npm-paket>
//   (npm pack @echogarden/espeak-ng-emscripten@0.3.5 && tar xzf echogarden-espeak-ng-emscripten-0.3.5.tgz)
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';

const pkg = process.argv[2];
if (!pkg) throw new Error('Ange katalogen med det uppackade npm-paketet.');
const version = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version;
// Byggrepots commit per version (gitHead i npm-registret), så att GPL-källkoden kan anges exakt.
const COMMITS = { '0.3.5': 'ea36b43595facf07f1c5dc487b9f0de3340c1b5e' };
const buildSrc = `https://github.com/echogarden-project/espeak-ng-emscripten${COMMITS[version] ? `/tree/${COMMITS[version]}` : ''}`;
const js = readFileSync(join(pkg, 'espeak-ng.js'), 'utf8');
const data = readFileSync(join(pkg, 'espeak-ng.data'));

const DIR = '/usr/share/espeak-ng-data/';
const CORE = ['phondata', 'phonindex', 'phontab', 'intonations'];
const DICTS = ['is_dict', 'sv_dict', 'no_dict', 'da_dict', 'en_dict'];
const VOICES = ['lang/gmq/is', 'lang/gmq/sv', 'lang/gmq/nb', 'lang/gmq/da', 'lang/gmq/fo', 'lang/gmw/en'];
// Stora ordlistor som hämtas först när rösten används (js/espeak-worker.js).
const LAZY = ['fo_dict'];

// Paketets fillista: loadPackage({files:[{filename:"…",start:…,end:…}, …],remote_package_size:…}).
const head = 'loadPackage({files:[';
const from = js.indexOf(head);
const to = js.indexOf('})', js.indexOf('remote_package_size:', from)) + 2;
if (from < 0 || to < 2) throw new Error('Hittar inte paketets fillista i espeak-ng.js.');
const files = new Map([...js.slice(from, to).matchAll(/filename:"([^"]+)",start:(\d+),end:(\d+)/g)].map(m => [m[1].slice(DIR.length), [+m[2], +m[3]]]));

const pick = name => {
  const range = files.get(name);
  if (!range) throw new Error(`${name} saknas i paketet`);
  return data.subarray(...range);
};

const out = join(ROOT, 'vendor', 'espeak-ng');
mkdirSync(out, { recursive: true });
const parts = [];
const list = [];
let pos = 0;
for (const name of [...CORE, ...DICTS, ...VOICES]) {
  const bytes = pick(name);
  list.push({ filename: DIR + name, start: pos, end: pos + bytes.length });
  parts.push(bytes);
  pos += bytes.length;
}
writeFileSync(join(out, 'espeak-ng.data'), Buffer.concat(parts));
for (const name of LAZY) writeFileSync(join(out, `${name}.data`), pick(name));
writeFileSync(join(out, 'espeak-ng.js'), js.slice(0, from) + `loadPackage(${JSON.stringify({ files: list, remote_package_size: pos })})` + js.slice(to));
copyFileSync(join(pkg, 'COPYING'), join(out, 'COPYING'));
writeFileSync(join(out, 'README.md'), `# espeak-ng (Emscripten)

Talsyntesen [eSpeak NG](https://github.com/espeak-ng/espeak-ng), kompilerad till JavaScript av
[Echogarden-projektet](https://github.com/echogarden-project/espeak-ng-emscripten)
(npm-paketet \`@echogarden/espeak-ng-emscripten\` ${version}). Licens: GNU GPL 3.0 (\`COPYING\`).

Motsvarande källkod (GPL 3.0, avsnitt 6):
- byggskripten för exakt denna version: ${buildSrc};
- espeak-ng i Echogardens version: https://github.com/echogarden-project/espeak-ng (grenen \`fork\`);
- originalet: https://github.com/espeak-ng/espeak-ng;
- npm-paketet som filerna kommer från: https://registry.npmjs.org/@echogarden/espeak-ng-emscripten/-/espeak-ng-emscripten-${version}.tgz.

Källkoden skickas också på begäran till den som har fått filerna från Augat.

Ändringar mot paketet (gjorda av \`tools/vendor-espeak.mjs\`):
- \`espeak-ng.data\` innehåller bara fonemdata, ordlistor och röstfiler för isländska, svenska, norska,
  danska, färöiska och engelska; fillistan i \`espeak-ng.js\` är ändrad därefter.
- Den färöiska ordlistan ligger i \`fo_dict.data\` och läses in först när den behövs.

Appen kör espeak-ng som ett eget program i en web worker (\`js/espeak-worker.js\`) och utbyter bara
text och ljud med det.
`);
console.log(`vendor/espeak-ng: espeak-ng.data ${(pos / 1024).toFixed(0)} kB (${list.length} filer), ${LAZY.map(n => `${n}.data ${(pick(n).length / 1024).toFixed(0)} kB`).join(', ')}`);
