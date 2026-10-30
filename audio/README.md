# Inspelningar

Här ligger mänskliga inläsningar, som går före talsyntesen i appen:

- `audio/<verk>/<NNN>.<språk>.<lager>.mp3` – en strof, t.ex. `audio/havamal/077.non.norm.mp3`;
- `audio/ord/<nyckel>.mp3` – ett enskilt ord (nyckeln ges av `wordAudioKey` i `js/fold.js`).

Inspelningar som gjorts i appen förs in med `node tools/import-recordings.mjs` och registreras av
`node tools/derive.mjs`. Allt annat läses upp i webbläsaren: med webbläsarens röst för språket, eller
med talsyntesen eSpeak NG (`vendor/espeak-ng/`).
