// Uppläsning. I första hand en inspelning (ljudfil i audio/), annars webbläsarens röst för språket,
// annars talsyntesen espeak-ng i webbläsaren (js/espeak.js). Vilken röst ett lager läses med och hur
// texten förbereds står i js/tts.js.
import { h, icon } from '../dom.js';
import { t } from '../i18n.js';
import { getWordAudio } from '../db.js';
import { speechPlan } from '../tts.js';
import { espeakSupported, synthesize } from '../espeak.js';

const synth = window.speechSynthesis;

function voiceFor(bcp47) {
  if (!synth || !bcp47) return null;
  const voices = synth.getVoices();
  const base = bcp47.split('-')[0];
  const alias = { nb: ['nb', 'no', 'nn'] }[base] ?? [base];
  return (
    voices.find(v => v.lang.toLowerCase() === bcp47.toLowerCase()) ??
    voices.find(v => alias.includes(v.lang.toLowerCase().split(/[-_]/)[0])) ??
    null
  );
}

let speaking = null; // knappen vars uppläsning (webbläsarens röst) pågår
let currentAudio = null;
let currentSrc = null;

const idle = btn => {
  btn.replaceChildren(icon('speaker'));
  btn.classList.remove('active');
};
const busy = btn => {
  btn.replaceChildren(icon('stop'));
  btn.classList.add('active');
};

// Uppläsningsknapp för en text i ett lager (lang, layer som i databasen). Webbläsarens röst används om
// den finns för språket, annars espeak-ng; finns ingen av dem är knappen avstängd.
export function ttsButton(lang, layer, text, label) {
  const plan = speechPlan(lang, layer, text);
  if (!plan) return null;
  const btn = h('button.icon-btn', { type: 'button', 'aria-label': t('speech.listenTo', { label }) }, icon('speaker'));
  const engine = () => (voiceFor(plan.bcp47) ? 'browser' : espeakSupported() ? 'espeak' : null);
  const refresh = () => {
    const e = engine();
    btn.disabled = !e;
    btn.title = e === 'browser' ? t('speech.listen', { label })
      : e === 'espeak' ? t('speech.listen', { label: t('stanza.synthetic', { lang: label }) })
      : t('speech.noVoice', { label });
  };
  refresh();
  synth?.addEventListener?.('voiceschanged', refresh);
  btn.addEventListener('click', async () => {
    if (speaking === btn) return synth.cancel();
    if (currentAudio && !currentAudio.paused && currentSrc === btn) return currentAudio.pause();
    stopSpeaking();
    if (engine() === 'browser') return speakBrowser(btn, plan);
    busy(btn);
    try {
      const { url, words } = await synthesize(plan.text, plan.voice, plan.speed);
      playUrl(btn, url, timedKaraoke(btn, plan, words), btn);
    } catch {
      idle(btn);
      btn.title = t('speech.fileError');
    }
  });
  return btn;
}

function speakBrowser(btn, plan) {
  synth.cancel();
  const u = new SpeechSynthesisUtterance(plan.text);
  u.voice = voiceFor(plan.bcp47);
  u.lang = u.voice?.lang ?? plan.bcp47;
  u.rate = 0.9;
  const offsets = wordOffsets(btn, plan);
  let current = null;
  const mark = el => {
    if (el === current) return;
    current?.classList.remove('speaking');
    current = el;
    current?.classList.add('speaking');
  };
  u.onboundary = e => {
    if (e.name && e.name !== 'word') return;
    mark(wordAt(offsets, e.charIndex));
  };
  u.onend = u.onerror = () => {
    mark(null);
    if (speaking === btn) speaking = null;
    idle(btn);
  };
  speaking = btn;
  busy(btn);
  synth.speak(u);
}

// Karaoke: orden i lagrets text (span.w) letas upp i uppläsningstexten i tur och ordning, förberedda
// på samma sätt som texten (omstavning). Ord som inte hittas markeras inte.
function wordOffsets(btn, plan) {
  const words = [...(btn.closest('.layer')?.querySelectorAll('.text .w, .il-gloss') ?? [])];
  const out = [];
  let pos = 0;
  for (const w of words) {
    const said = plan.prep(w.textContent.trim()).replace(/[,.;:!?]+$/, '');
    const i = said ? plan.text.indexOf(said, pos) : -1;
    if (i >= 0) {
      out.push({ start: i, el: w.classList.contains('il-gloss') ? w.parentElement : w });
      pos = i + said.length;
    }
  }
  return out;
}

function wordAt(offsets, charIndex) {
  let hit = null;
  for (const o of offsets) if (o.start <= charIndex) hit = o;
  return hit?.el ?? null;
}

// Karaoke med espeak-ngs tidpunkter för varje ord: exakt följsamhet.
function timedKaraoke(btn, plan, words) {
  const offsets = wordOffsets(btn, plan);
  if (!offsets.length || !words.length) return null;
  return seconds => {
    const ms = seconds * 1000;
    let w = null;
    for (const x of words) if (x.ms <= ms) w = x;
    return w ? wordAt(offsets, w.pos) : null;
  };
}

export const stopSpeaking = () => {
  synth?.cancel();
  if (currentAudio) currentAudio.pause();
};

// Uttal av ett fornisländskt ord: inspelning om den finns, annars talsyntes.
export function wordButton(word) {
  const path = getWordAudio(word);
  return path ? audioFileButton(path, t('speech.norse')) : ttsButton('non', 'word', word, t('speech.norse'));
}

// Inspelad ljudfil (audio/), spelas i stället för talsyntes.
export function audioFileButton(src, label) {
  const btn = h('button.icon-btn', { type: 'button', title: t('speech.listen', { label }), 'aria-label': t('speech.listenTo', { label }) }, icon('speaker'));
  btn.addEventListener('click', () => {
    if (currentAudio && !currentAudio.paused && currentSrc === src) return currentAudio.pause();
    stopSpeaking();
    playUrl(btn, src, proportionalKaraoke(btn), src);
  });
  return btn;
}

// Utan tidsstämplar per ord fördelas speltiden över orden i lagret efter deras längd, med extra tid
// för skiljetecken – ungefärligt.
function proportionalKaraoke(btn) {
  const words = [...(btn.closest('.layer')?.querySelectorAll('.text .w, .il-word') ?? [])];
  if (!words.length) return null;
  const weight = w => w.textContent.trim().length + 2 + (/[,.;:!?–]$/.test(w.nextSibling?.textContent ?? w.textContent) ? 4 : 0);
  const weights = words.map(weight);
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  return (seconds, duration) => {
    if (!duration) return null;
    let goal = (seconds / duration) * total;
    let i = 0;
    while (i < words.length - 1 && goal > weights[i]) goal -= weights[i++];
    return words[i];
  };
}

// Spelar ljudet (klick igen stoppar). wordAt(sekunder, längd) ger ordet som ska markeras.
function playUrl(btn, url, wordAtTime, id) {
  const audio = (currentAudio = new Audio(url));
  currentSrc = id;
  let current = null;
  const mark = el => {
    if (el === current) return;
    current?.classList.remove('speaking');
    current = el;
    current?.classList.add('speaking');
  };
  if (wordAtTime) audio.addEventListener('timeupdate', () => mark(wordAtTime(audio.currentTime, audio.duration)));
  const reset = () => {
    mark(null);
    idle(btn);
  };
  audio.addEventListener('pause', reset);
  audio.addEventListener('ended', reset);
  busy(btn);
  audio.play().catch(() => {
    reset();
    btn.title = t('speech.fileError');
  });
}
