// Appens startpunkt: öppnar databasen, väljer gränssnittsspråk, registrerar vyerna för adresserna (#/…)
// och startar routern. Vyerna finns i js/views/, databasfrågorna i js/db.js.
import { openDatabase, getUiLanguages, getUiTexts } from './db.js';
import { route, start, dispatch } from './router.js';
import { initTexts, setLanguage, languageSelect, uiLang } from './i18n.js';
import { settings, save, startLayers } from './state.js';
import { libraryView } from './views/library.js';
import { overviewView } from './views/overview.js';
import { stanzaView } from './views/stanza.js';
import { searchView } from './views/search.js';
import { lexiconView } from './views/lexicon.js';
import { sourcesView } from './views/sources.js';
import { themesView, themeView } from './views/themes.js';
import { registerView, entityView } from './views/register.js';
import { reviewView } from './views/review-layer.js';
import { recordView } from './views/record.js';
import { learnView, flashcardsView, quizView, memorizeView, pronunciationView, grammarView, courseView, stanzaQuizView, matchView, stagesView } from './views/learn.js';

// Texter som visas innan databasen (och därmed gränssnittstexterna) har lästs in.
const BOOT = {
  sv: ['Öppnar databasen …', 'Kunde inte läsa databasen: {msg}'],
  da: ['Åbner databasen …', 'Kunne ikke læse databasen: {msg}'],
  no: ['Åpner databasen …', 'Kunne ikke lese databasen: {msg}'],
  en: ['Opening the database …', 'Could not read the database: {msg}'],
  is: ['Opna gagnagrunninn …', 'Ekki tókst að lesa gagnagrunninn: {msg}'],
  fo: ['Opni dátugrunnin …', 'Kundi ikki lesa dátugrunnin: {msg}'],
};
const [loadingText, errorText] = BOOT[settings.uiLang] ?? BOOT.sv;
const loading = document.getElementById('loading');
const bar = loading.querySelector('progress');
loading.querySelector('p').textContent = loadingText;

try {
  await openDatabase(p => (bar.value = p));
  loading.remove();
} catch (e) {
  loading.querySelector('p').textContent = errorText.replace('{msg}', e.message);
  throw e;
}

initTexts(getUiLanguages(), getUiTexts);
setLanguage(settings.uiLang);

// Språkväljaren i sidhuvudet byter alla texter och ritar om aktuell vy.
// Har användaren kvar startförvalet byts även lagren till det nya språket.
let before = uiLang();
document.querySelector('.top').append(
  languageSelect(() => {
    if (settings.layers.join() === startLayers(before).join()) save({ layers: startLayers(uiLang()) });
    before = uiLang();
    dispatch();
  }),
);

route('/', libraryView);
route('/w/:work', overviewView);
route('/w/:work/:n', stanzaView);
route('/sok', searchView);
route('/ord', lexiconView);
route('/ord/:form', lexiconView);
route('/kallor', sourcesView);
route('/tema', themesView);
route('/tema/:id', themeView);
route('/register', registerView);
route('/register/:id', entityView);
route('/granska', reviewView);
route('/spela-in', recordView);
route('/lar', learnView);
route('/lar/kort', flashcardsView);
route('/lar/quiz', quizView);
route('/lar/memorera/:n', memorizeView);
route('/lar/uttal', pronunciationView);
route('/lar/grammatik', grammarView);
route('/lar/kurs', courseView);
route('/lar/sprak', stagesView);
route('/lar/strofquiz', stanzaQuizView);
route('/lar/para', matchView);
route('*', libraryView);

start();

// Offlineläge: service worker cachar appen, databasen och typsnitten.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
