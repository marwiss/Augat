# espeak-ng (Emscripten)

Talsyntesen [eSpeak NG](https://github.com/espeak-ng/espeak-ng), kompilerad till JavaScript av
[Echogarden-projektet](https://github.com/echogarden-project/espeak-ng-emscripten)
(npm-paketet `@echogarden/espeak-ng-emscripten` 0.3.5). Licens: GNU GPL 3.0 (`COPYING`).

Källkoden finns på https://github.com/echogarden-project/espeak-ng (grenen `fork`) och
https://github.com/espeak-ng/espeak-ng.

Ändringar mot paketet (gjorda av `tools/vendor-espeak.mjs`):
- `espeak-ng.data` innehåller bara fonemdata, ordlistor och röstfiler för isländska, svenska, norska,
  danska, färöiska och engelska; fillistan i `espeak-ng.js` är ändrad därefter.
- Den färöiska ordlistan ligger i `fo_dict.data` och läses in först när den behövs.

Appen kör espeak-ng som ett eget program i en web worker (`js/espeak-worker.js`) och utbyter bara
text och ljud med det.
