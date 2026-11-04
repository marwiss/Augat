// Gränssnittsspråk: alla texter i appen hämtas med t('nyckel', { variabler }) ur databasen (tabellen
// ui_text); svenska är grund och reserv för saknade nycklar. Samma språkval styr också vilket språk
// beskrivningar, teman, register och översättningar visas på, med reservordningen i ui_language.fallback.
// Platshållare i texterna: {namn} fylls i med variabeln, {app} är appens namn och {n|strof|strofer} ger
// talet och rätt numerusform enligt språkets pluralregler (Intl.PluralRules, t.ex. isländskans 21 = singular).
import { settings, save } from './state.js';
import { APP } from './app-info.js';

let languages = []; // [{ code, name_native, fallback: ['da', 'no', …] }] i språkväljarens ordning
let loadTexts = () => new Map(); // språk -> Map(nyckel -> text), ges av initTexts
let base = new Map(); // svenska texter (reserv)
let dict = new Map(); // texter på det valda språket
let current = 'sv';
let plural = new Intl.PluralRules('sv');

export const uiLang = () => current;
export const uiLanguages = () => languages;
export const langChain = (lang = current) => languages.find(l => l.code === lang)?.fallback ?? [lang, 'sv', 'en'];

// Första språket i reservkedjan som finns bland de tillgängliga (t.ex. språk med glosor).
export function pickLang(available, lang = current) {
  const set = new Set(available);
  return langChain(lang).find(l => set.has(l)) ?? [...set][0];
}

// Texterna att använda: språket, dess texter (null = svenska) och de svenska texterna som reserv.
// Anropas av setLanguage; testerna anropar den direkt med texter ur databasen.
export function useTexts(code, texts, svTexts) {
  base = svTexts;
  dict = texts ?? svTexts;
  current = code;
  plural = new Intl.PluralRules(code);
}

// Gränssnittsspråken och funktionen som läser ett språks texter (ur databasen, se main.js). i18n.js
// importerar inte db.js själv, eftersom db.js använder språkvalet (en cirkel som den fristående
// varianten inte klarar).
export function initTexts(uiLanguages, load) {
  languages = uiLanguages;
  loadTexts = load;
}

// Byter gränssnittsspråk (efter initTexts). Okända språk ger svenska.
export function setLanguage(code) {
  if (!languages.some(l => l.code === code)) code = 'sv';
  useTexts(code, code === 'sv' ? null : loadTexts(code), base.size ? base : loadTexts('sv'));
  if (settings.uiLang !== code) save({ uiLang: code });
  document.documentElement.lang = code;
  translateStatic();
}

// Texten för nyckeln på det valda språket (svenska som reserv), med platshållarna ifyllda.
export function t(key, vars = {}) {
  const text = dict.get(key) ?? base.get(key);
  if (text == null) return key;
  const all = { app: APP.name, ...vars };
  return text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (m, k, one, other) => {
    if (!(k in all)) return m;
    if (one === undefined) return all[k];
    return `${all[k]} ${plural.select(Number(all[k])) === 'one' ? one : other}`;
  });
}

// Finns nyckeln (på aktuellt språk eller svenska)?
export const has = key => dict.has(key) || base.has(key);

// Element i index.html med data-i18n="nyckel" (och data-i18n-attr="aria-label:nyckel").
export function translateStatic(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-attr]'))
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':');
      el.setAttribute(attr, t(key));
    }
}

// Språknamn (fornisländska, svenska …) och lagernamn med reserv till databasens svenska namn.
export const langName = (code, fallback) => (has(`lang.${code}`) ? t(`lang.${code}`) : fallback ?? code);
// Språknamnet inne i en mening: gemener utom på engelska (”släktord på svenska”, ”Swedish cognate”).
export const langNameInline = code => (current === 'en' ? langName(code) : langName(code).toLocaleLowerCase(current));
export const layerName = code => t(`layer.${code}`);
export const layerDesc = (code, fallback) => (has(`layerDesc.${code}`) ? t(`layerDesc.${code}`) : fallback ?? '');

// Rubrik för ett lager i katalogen: "Svenska – ord för ord", "Danska – klassisk översättning (Winkel Horn 1869)".
export function layerLabel(l, { short = false } = {}) {
  const lang = l.lang === 'is' && l.layer !== 'modern' && has('lang.isShort') ? t('lang.isShort') : langName(l.lang, l.lang_name);
  let name;
  if (l.layer === 'old') return short ? t('layer.old.short') : `${lang}${l.year ? ` ${t('period', { y: l.year })}` : ''} (${t('status.rekonstruktion').toLowerCase()})`;
  else if (l.layer === 'modern') return short ? layerName('modern').charAt(0).toUpperCase() + layerName('modern').slice(1) : lang;
  else name = has(`layer.${l.layer}.${l.lang}`) ? t(`layer.${l.layer}.${l.lang}`) : layerName(l.layer);
  if (l.credit) name += ` (${l.credit})`;
  return short ? name.charAt(0).toUpperCase() + name.slice(1) : `${lang} – ${name}`;
}

// Väljare i sidhuvudet.
export function languageSelect(onchange) {
  const sel = document.createElement('select');
  sel.className = 'ui-lang';
  sel.setAttribute('aria-label', t('ui.language'));
  sel.title = t('ui.language');
  for (const l of languages) {
    const o = document.createElement('option');
    o.value = l.code;
    o.textContent = l.name_native;
    o.selected = l.code === current;
    sel.append(o);
  }
  sel.addEventListener('change', () => {
    setLanguage(sel.value);
    sel.setAttribute('aria-label', t('ui.language'));
    sel.title = t('ui.language');
    onchange?.();
  });
  return sel;
}

// Källor: appens egna källor har översatta namn, och licenstexterna översätts mönstervis.
export function sourceText(id, field, value) {
  const key = `source.${id}.${field}`;
  if (has(key)) return t(key);
  if (field !== 'license' || !value) return value;
  return value
    .replace(/författaren död (\d+)/, (_, y) => t('license.died', { y }))
    .replace(/utgiven (\d+)/, (_, y) => t('license.published', { y }))
    .replace('(ordboken)', `(${t('license.dictionary')})`)
    .replace('digitalisering', t('license.digitization'))
    .replace('Fria att använda och återpublicera (besked från institutet 2026)', t('license.handritFree'));
}
