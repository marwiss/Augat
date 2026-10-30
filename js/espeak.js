// Talsyntes med espeak-ng direkt i webbläsaren, för språk som webbläsaren saknar röst för (fornnordiska,
// de rekonstruerade språkformerna, ofta isländska och färöiska). Syntesen körs i en web worker
// (js/espeak-worker.js), så att sidan inte stannar medan ljudet räknas fram. Inga ljudfiler behöver
// lagras: ljudet blir en WAV-fil i minnet, och de senaste behålls för att kunna spelas igen direkt.
// Workern kräver http(s); öppnas appen direkt från disken används bara webbläsarens röster.

export const espeakSupported = () => typeof Worker !== 'undefined' && location.protocol !== 'file:';

let worker = null;
let seq = 0;
const pending = new Map();
const recent = new Map(); // nyckel → { url, words }, de senaste uppläsningarna
const KEEP = 12;

function getWorker() {
  if (worker) return worker;
  // Sökvägen räknas från index.html (inte import.meta, som den fristående varianten inte tillåter).
  worker = new Worker('js/espeak-worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    pending.delete(data.id);
    if (!p) return;
    if (data.error) p.reject(new Error(data.error));
    else p.resolve(data);
  };
  worker.onerror = e => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'espeak-ng'));
    pending.clear();
    worker = null;
  };
  return worker;
}

function wav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  new Int16Array(buf, 44).set(samples);
  return new Blob([buf], { type: 'audio/wav' });
}

// Läser upp `text` med espeak-ng-rösten `voice`. Ger { url (blob:), words: [{ ms, pos, len }] }, där pos
// är ordets teckenposition i texten.
export async function synthesize(text, voice, speed = 125) {
  const key = `${voice}|${speed}|${text}`;
  const hit = recent.get(key);
  if (hit) {
    recent.delete(key);
    recent.set(key, hit);
    return hit;
  }
  const id = ++seq;
  const data = await new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, text, voice, speed });
  });
  const result = { url: URL.createObjectURL(wav(data.samples, data.rate)), words: data.words };
  recent.set(key, result);
  if (recent.size > KEEP) {
    const [oldKey, old] = recent.entries().next().value;
    URL.revokeObjectURL(old.url);
    recent.delete(oldKey);
  }
  return result;
}
