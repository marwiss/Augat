// Användarens inställningar: gränssnittsspråk och valda lager (sparas i webbläsaren, se storage.js).
import { readStore, writeStore } from './storage.js';

const STORE = 'settings.v1';

// Språk med ord-för-ord, bokstavlig betydelse och förklaring.
export const STUDY_LANGS = ['sv', 'da', 'no', 'en', 'fo'];

// Startförvalet följer gränssnittsspråket. Isländska: modern isländsk text och isländsk förklaring
// med engelska glosor (isländska saknar ord-för-ord).
export function startLayers(lang) {
  if (lang === 'is') return ['non:norm', 'is:modern', 'en:wfw', 'is:explain'];
  const l = STUDY_LANGS.includes(lang) ? lang : 'sv';
  return ['non:norm', `${l}:wfw`, `${l}:literal`, `${l}:explain`];
}

// Lagerväljarens förval finns i databasen (layer_preset, se getLayerPresets i db.js).
// Lagren i ett förval (se getLayerPresets i db.js). Förvalet utan lager följer gränssnittsspråket, och
// textkritiken, som finns på alla gränssnittsspråk, visas på det valda.
export const presetLayers = (p, lang) =>
  (p.layers.length ? p.layers : startLayers(lang)).map(k => (k === 'sv:textnote' ? `${lang}:textnote` : k));

function browserLang() {
  const l = (navigator.language ?? 'sv').toLowerCase().slice(0, 2);
  return { nb: 'no', nn: 'no' }[l] ?? l; // okända språk blir svenska i setLanguage
}

function load() {
  const stored = readStore(STORE, {});
  // Äldre inställning: translationLang gällde beskrivningar och lärverktyg.
  const uiLang = stored.uiLang ?? stored.translationLang ?? browserLang();
  return { layers: startLayers(uiLang), showMissing: true, ...stored, uiLang };
}

export const settings = load();

export function save(patch) {
  Object.assign(settings, patch);
  writeStore(STORE, settings);
}
