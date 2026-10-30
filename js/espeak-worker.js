// Web worker som kör talsyntesen espeak-ng (vendor/espeak-ng, GPL-3.0) som ett eget program: den tar
// emot text och röst och skickar tillbaka ljudet (16 bit PCM) och ordens tidpunkter. Se js/espeak.js.
import createEspeak from '../vendor/espeak-ng/espeak-ng.js';

const BASE = new URL('../vendor/espeak-ng/', import.meta.url).href;
const DATA_DIR = '/usr/share/espeak-ng-data';
// Stora ordlistor ligger utanför datapaketet och hämtas första gången rösten används.
const LAZY = { fo: 'fo_dict' };
const loaded = new Set();
let ready = null;

const init = () => (ready ??= createEspeak({ locateFile: f => BASE + f }).then(m => ({ m, synth: new m.eSpeakNGWorker() })));

self.onmessage = async ({ data: { id, text, voice, speed } }) => {
  try {
    const { m, synth } = await init();
    const dict = LAZY[voice];
    if (dict && !loaded.has(dict)) {
      const res = await fetch(`${BASE}${dict}.data`);
      if (!res.ok) throw new Error(`${dict}: ${res.status}`);
      m.FS_createDataFile(DATA_DIR, dict, new Uint8Array(await res.arrayBuffer()), true, false, true);
      loaded.add(dict);
    }
    synth.set_voice(voice);
    synth.set_rate(speed);
    const chunks = [];
    const words = [];
    synth.synthesize(text, (audio, events) => {
      chunks.push(audio);
      // text_position räknas från 1; audio_position i millisekunder.
      for (const e of events) if (e.type === 'word') words.push({ ms: e.audio_position, pos: e.text_position - 1, len: e.word_length });
      return false;
    });
    const samples = new Int16Array(chunks.reduce((n, c) => n + c.length, 0));
    let off = 0;
    for (const c of chunks) {
      samples.set(c, off);
      off += c.length;
    }
    self.postMessage({ id, samples, rate: synth.get_samplerate(), words }, [samples.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String(e?.message ?? e) });
  }
};
