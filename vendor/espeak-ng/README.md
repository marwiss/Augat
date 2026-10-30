# espeak-ng (Emscripten)

Talsyntesen [eSpeak NG](https://github.com/espeak-ng/espeak-ng), kompilerad till JavaScript av
[Echogarden-projektet](https://github.com/echogarden-project/espeak-ng-emscripten)
(npm-paketet `@echogarden/espeak-ng-emscripten` 0.3.5). Licens: GNU GPL 3.0 (`COPYING`).

Motsvarande källkod (GPL 3.0, avsnitt 6):
- byggskripten för exakt denna version: https://github.com/echogarden-project/espeak-ng-emscripten/tree/ea36b43595facf07f1c5dc487b9f0de3340c1b5e;
- espeak-ng i Echogardens version: https://github.com/echogarden-project/espeak-ng (grenen `fork`);
- originalet: https://github.com/espeak-ng/espeak-ng;
- npm-paketet som filerna kommer från: https://registry.npmjs.org/@echogarden/espeak-ng-emscripten/-/espeak-ng-emscripten-0.3.5.tgz.

Källkoden skickas också på begäran till den som har fått filerna från Augat.

Ändringar mot paketet (gjorda av `tools/vendor-espeak.mjs`):
- `espeak-ng.data` innehåller bara fonemdata, ordlistor och röstfiler för isländska, svenska, norska,
  danska, färöiska och engelska; fillistan i `espeak-ng.js` är ändrad därefter.
- Den färöiska ordlistan ligger i `fo_dict.data` och läses in först när den behövs.

Appen kör espeak-ng som ett eget program i en web worker (`js/espeak-worker.js`) och utbyter bara
text och ljud med det.
