// Inspelning av uppläsningar strof för strof (MediaRecorder). Inspelningarna sparas i IndexedDB
// och exporteras som en zip-fil med en förteckning; tools/import-recordings.mjs för in dem i appen,
// där de ersätter talsyntesen för samma strof, språk och lager.
import { getStanza, getStanzaCount } from '../db.js';
import { readStore, writeStore } from '../storage.js';
import { h, mount, icon, download, rich } from '../dom.js';
import { t, uiLang, langName, layerName } from '../i18n.js';
import { setTitle, setActiveNav, workParam, workPicker, routeWith } from './common.js';
import { putRecording, getRecording, deleteRecording, recordingKeys, allRecordings } from '../recstore.js';
import { makeZip } from '../zip.js';

const READER = 'reader';
const REC_LANGS = ['non', 'is', 'sv', 'da', 'no', 'en', 'fo'];
const REC_LAYERS = ['norm', 'modern', 'classic', 'literal', 'lines', 'explain', 'textnote'];
const MIMES = [['audio/webm;codecs=opus', 'webm'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/mp4', 'm4a'], ['audio/webm', 'webm']];
export const EXT = mime => (MIMES.find(([m]) => mime.startsWith(m.split(';')[0]))?.[1] ?? 'webm');

const pad = n => String(n).padStart(3, '0');
// Hávamál saknar verksprefix (så hette inspelningarna innan appen fick fler verk).
const recKey = (work, n, lang, layer) => `${work === 'havamal' ? '' : `${work}.`}${pad(n)}.${lang}.${layer}`;
const readerName = () => String(readStore(READER, ''));

function layersFor(s, lang) {
  if (lang === 'non') return ['norm'];
  return REC_LAYERS.filter(layer => layer !== 'norm' && s.texts.some(x => x.lang === lang && x.layer === layer));
}

// Manus: lagrets text; rad för rad läses bara översättningsraderna.
function scriptFor(s, lang, layer) {
  const text = s.texts.find(x => x.lang === lang && x.layer === layer)?.text ?? '';
  if (layer === 'lines') return text.split('\n').map(l => l.split(' ¦ ')[0].replace(/[[\]]/g, '')).join('\n');
  return text.replace(/[*{}]/g, '');
}

let active = null; // pågående inspelning { recorder, stream, timer, leaving }
// leaving: sidan lämnas – inspelningen sparas, men vyn uppdateras inte och går inte vidare.
function stopActive(leaving = false) {
  if (!active) return;
  clearInterval(active.timer);
  active.leaving = leaving;
  if (active.recorder.state !== 'inactive') active.recorder.stop();
  active.stream.getTracks().forEach(tr => tr.stop());
  active = null;
}
// Mikrofonen stängs när man navigerar bort, även till en annan vy.
window.addEventListener('hashchange', () => stopActive(true));

async function exportZip() {
  const recs = await allRecordings();
  if (!recs.length) return;
  const rows = ['fil\tuppläsare\tdatum\tsekunder'];
  const entries = [];
  for (const r of recs.sort((a, b) => a.key.localeCompare(b.key))) {
    const name = `${r.key}.${EXT(r.mime)}`;
    entries.push({ name, data: new Uint8Array(await r.blob.arrayBuffer()) });
    rows.push([name, (r.reader ?? '').replace(/\s+/g, ' ').trim(), new Date(r.date).toISOString(), r.secs ?? ''].join('\t'));
  }
  entries.push({ name: 'inspelningar.tsv', data: new TextEncoder().encode(rows.join('\n') + '\n') });
  const who = (readerName() || 'uppläsare').replace(/[^\p{L}\p{N}]+/gu, '-');
  download(`inspelningar-${who}.zip`, new Blob([makeZip(entries)], { type: 'application/zip' }));
}

export function recordView(params, query = {}) {
  stopActive(true);
  const work = workParam(query);
  const count = getStanzaCount(work);
  const lang = REC_LANGS.includes(query.sprak) ? query.sprak : 'non';
  const layers = layersFor(getStanza(work, 1, uiLang()), lang);
  const layer = layers.includes(query.lager) ? query.lager : layers[0];
  const number = Math.min(count, Math.max(1, Number(query.n) || 1));
  const s = getStanza(work, number, uiLang());
  const key = recKey(work, number, lang, layer);
  setTitle(t('record.title', { n: number }));
  setActiveNav('learn');
  const { link, go } = routeWith('/spela-in', { verk: work, sprak: lang, lager: layer, n: number });

  const supported = typeof MediaRecorder !== 'undefined' && navigator.mediaDevices?.getUserMedia;
  const status = h('p.rec-status.muted');
  const progress = h('p.muted');
  const player = h('audio', { controls: true, hidden: true });
  const recBtn = h('button.btn.btn-primary', { type: 'button', disabled: !supported }, `● ${t('record.start')}`);
  const delBtn = h('button.btn', { type: 'button', hidden: true }, t('record.delete'));
  const auto = h('input', { type: 'checkbox', checked: query.auto === '1' });

  let playerUrl = null;
  const refresh = async () => {
    const rec = await getRecording(key).catch(() => null);
    if (playerUrl) URL.revokeObjectURL(playerUrl);
    playerUrl = null;
    if (rec) {
      status.textContent = t('record.saved', { date: new Date(rec.date).toLocaleString(uiLang()), s: rec.secs ?? '?' });
      player.src = playerUrl = URL.createObjectURL(rec.blob);
      player.hidden = false;
      delBtn.hidden = false;
    } else {
      status.textContent = supported ? t('record.none') : t('record.unsupported');
      player.hidden = true;
      delBtn.hidden = true;
    }
    const keys = await recordingKeys().catch(() => []);
    const mine = k => (work === 'havamal' ? /^\d/.test(k) : k.startsWith(`${work}.`));
    const done = keys.filter(k => mine(k) && k.endsWith(`.${lang}.${layer}`)).length;
    progress.textContent = t('record.progress', { done, count, all: keys.length });
  };

  let starting = false; // väntar på mikrofonen – ett andra klick ska inte öppna en till
  recBtn.addEventListener('click', async () => {
    if (active) return stopActive();
    if (starting) return;
    starting = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      status.textContent = t('record.noMic', { msg: e.message || e.name });
      return;
    } finally {
      starting = false;
    }
    // Lämnade man sidan medan mikrofonen startade hör strömmen inte längre till någon vy.
    if (!recBtn.isConnected) return stream.getTracks().forEach(tr => tr.stop());
    const [mime] = MIMES.find(([m]) => MediaRecorder.isTypeSupported(m)) ?? [''];
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
    const chunks = [];
    const started = Date.now();
    const session = { recorder, stream, leaving: false };
    recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
    recorder.onstop = async () => {
      const type = recorder.mimeType || mime || 'audio/webm';
      const secs = Math.round((Date.now() - started) / 100) / 10;
      try {
        await putRecording(key, { blob: new Blob(chunks, { type }), mime: type, reader: readerName(), date: Date.now(), secs });
      } catch (e) {
        if (!session.leaving) status.textContent = t('record.saveError', { msg: e?.message || e?.name || '' });
        recBtn.textContent = `● ${t('record.start')}`;
        recBtn.classList.remove('rec-live');
        return;
      }
      if (session.leaving) return;
      recBtn.textContent = `● ${t('record.start')}`;
      recBtn.classList.remove('rec-live');
      if (auto.checked && number < count) go({ n: number + 1, auto: '1' });
      else refresh();
    };
    recorder.start();
    session.timer = setInterval(() => { status.textContent = t('record.recording', { s: Math.round((Date.now() - started) / 1000) }); }, 250);
    active = session;
    recBtn.textContent = `■ ${t('record.stop')}`;
    recBtn.classList.add('rec-live');
    status.textContent = t('record.recording', { s: 0 });
  });
  delBtn.addEventListener('click', async () => { await deleteRecording(key); refresh(); });

  const reader = h('input', { type: 'text', autocomplete: 'name', oninput: e => writeStore(READER, e.target.value) });
  reader.value = readerName();
  const script = scriptFor(s, lang, layer);

  mount(
    h('section.review.record',
      h('header.page-head',
        h('h1', t('record.heading')),
        h('p.lede', t('record.lede')),
        h('p.muted.consent', rich(t('record.consent'))),
        h('div.rv-settings',
          h('label', h('span', t('record.reader')), reader),
          workPicker(work, w => go({ verk: w, n: 1 })),
          h('label', h('span', t('record.lang')),
            h('select', { onchange: e => go({ sprak: e.target.value, lager: null, n: 1 }) },
              REC_LANGS.map(c => h('option', { value: c, selected: c === lang }, langName(c))))),
          h('label', h('span', t('record.layer')),
            h('select', { onchange: e => go({ lager: e.target.value, n: 1 }) },
              layers.map(c => h('option', { value: c, selected: c === layer }, layerName(c))))),
        ),
        progress,
        h('div.stanza-nav',
          h('a.icon-btn', { href: number > 1 ? link({ n: number - 1 }) : null, 'aria-label': t('common.prev') }, icon('left')),
          h('h2', t('common.stanza', { n: number })),
          h('a.icon-btn', { href: number < count ? link({ n: number + 1 }) : null, 'aria-label': t('common.next') }, icon('right')),
          h('span.spacer'),
          h('button.btn', { type: 'button', onclick: exportZip }, t('record.export')),
        ),
      ),
      h('section.layer', h('div.rec-script', { class: lang === 'non' ? 'medieval' : '', lang: lang === 'non' ? 'non' : lang }, script || '—')),
      h('div.rec-panel', recBtn, player, delBtn, status),
      h('label.muted', auto, ` ${t('record.nextAuto')}`),
      h('p.muted', t('record.tip')),
    ),
  );
  refresh();
}
