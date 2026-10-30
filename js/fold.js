// Diakritikvikning för sökning. Delas mellan webbläsaren och tools/.
// Samma funktion används när databasen byggs och när användaren söker,
// så att "thorf", "þörf" och "þǫrf" alla hittar samma ord.

const SPECIAL = {
  'þ': 'th', 'ð': 'd', 'æ': 'ae', 'œ': 'oe', 'ø': 'o', 'ß': 'ss',
  'ſ': 's', 'ꝺ': 'd', 'ꝼ': 'f', 'ꞅ': 's', 'ꝛ': 'r', 'ꜹ': 'av', 'ꝩ': 'v',
  'ı': 'i', 'ȷ': 'j', 'ƀ': 'b', 'ꝥ': 'th', 'ꝗ': 'q', 'ł': 'l',
};

export function fold(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/[þðæœøßſꝺꝼꞅꝛꜹꝩıȷƀꝥꝗł]/g, c => SPECIAL[c])
    .normalize('NFD')
    .replace(/[̀-ͯ᷀-᷿]/g, '')
    .replace(/[’'`´]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Filnamn för ljud av ett enskilt ord (audio/ord/<nyckel>.mp3): vikt form + kort hash av
// den exakta stavningen, så att t.ex. "vera" och "véra" inte krockar.
export function wordAudioKey(word) {
  const w = word.normalize('NFC').toLowerCase();
  let h = 0x811c9dc5;
  for (const ch of w) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return `${fold(w).replace(/[^a-z0-9]+/g, '_')}-${h.toString(16).padStart(8, '0').slice(0, 6)}`;
}
