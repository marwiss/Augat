// Lärverktyg: flashkort, quiz, memorering, uttalsguide och grammatiköversikt.
import { getPronunciation, getFlashDeck, getQuizPool, getMorphExamples, getStanza, getStanzaCount, getCourse, getStanzaList, cognateLang, getParadigms } from '../db.js';
import { h, mount, icon, rich } from '../dom.js';
import { href, navigate } from '../router.js';
import { STUDY_LANGS } from '../state.js';
import { posName, describeMorph, headword } from '../grammar.js';
import { t, has, uiLang, pickLang, langName, langNameInline } from '../i18n.js';
import { toIpa } from '../ipa.js';
import { ttsButton, wordButton, audioFileButton } from '../components/speech.js';
import {
  listBookmarks, listNotes, cardState, gradeCard, cardStats, recordQuiz, quizStats,
} from '../personal.js';
import { setTitle, setActiveNav, workParam, workPicker, dailyStanzaRef, stanzaRef } from './common.js';
import { paradigmTable } from '../components/paradigm-table.js';
import { cognateView } from '../components/cognate.js';

// Betydelser visas på gränssnittsspråket, eller närmaste språk med glosor.
const lang = () => pickLang(STUDY_LANGS);
const glossNote = () => (lang() !== uiLang() ? h('p.muted', t('learn.glossLang', { lang: has(`langIn.${lang()}`) ? t(`langIn.${lang()}`) : langName(lang()).toLowerCase() })) : null);

const stanzaLabel = stanzaRef;

const shell = (title, ...body) => {
  setTitle(title, t('learn.title'));
  setActiveNav('learn');
  mount(h('section.learn', h('header.page-head', h('p.crumbs', h('a', { href: href('/lar') }, t('learn.title'))), h('h1', title)), ...body));
};

// --- Översikt ------------------------------------------------------------------

export function learnView() {
  setTitle(t('learn.title'));
  setActiveNav('learn');
  const tools = [
    ['/lar/kort', 'cards'],
    ['/lar/kurs', 'course'],
    ['/lar/sprak', 'stages'],
    ['/lar/quiz', 'quiz'],
    ['/lar/strofquiz', 'stanzaQuiz'],
    ['/lar/para', 'match'],
    [memorizeLink(dailyStanzaRef()), 'memorize'],
    ['/lar/uttal', 'pron'],
    ['/lar/grammatik', 'grammar'],
    ['/granska', 'review'],
    ['/spela-in', 'record'],
  ];
  const bookmarks = listBookmarks();
  const notes = listNotes();
  mount(
    h('section.learn',
      h('header.page-head', h('h1', t('learn.title')), h('p.lede', t('learn.lede'))),
      h('div.work-grid', tools.map(([path, key]) =>
        h('a.work-card', { href: path.startsWith('#') ? path : href(path) }, h('span.work-title', t(`learn.${key}`)), h('span.work-desc', t(`learn.${key}Desc`))))),
      h('h2', t('learn.bookmarks')),
      bookmarks.length
        ? h('div.lemma-cloud', bookmarks.sort((a, b) => a.number - b.number).map(b => h('a.chip', { href: href(`/w/${b.work}/${b.number}`) }, stanzaLabel(b.work, b.number))))
        : h('p.muted', t('learn.noBookmarks')),
      h('h2', t('learn.notes')),
      notes.length
        ? h('div.theme-list', notes.sort((a, b) => a.number - b.number).map(n =>
            h('a.result', { href: href(`/w/${n.work}/${n.number}`) }, h('span.result-head', stanzaLabel(n.work, n.number)), h('span.result-text', n.text))))
        : h('p.muted', t('learn.noNotes')),
    ),
  );
}

// Memorering av en strof (dagens strof om ingen anges).
const memorizeLink = ref => href(`/lar/memorera/${ref?.n ?? 1}`, ref ? { verk: ref.work } : {});

// --- Flashkort -------------------------------------------------------------------

export function flashcardsView() {
  const deck = getFlashDeck(300);
  const now = Date.now();
  // Förfallna kort först, sedan nya i frekvensordning (högst 20 nya per pass).
  const due = deck.filter(c => cardState(c.id).box > 0 && cardState(c.id).due <= now);
  const fresh = deck.filter(c => cardState(c.id).box === 0).slice(0, 20);
  const queue = [...due, ...fresh];
  let i = 0;
  let shown = false;
  const area = h('div.flash-area');
  const stats = h('p.muted');

  const updateStats = () => {
    const b = cardStats();
    stats.textContent = t('cards.stats', { boxes: b.slice(1).map((n, k) => `${k + 1}: ${n}`).join(' · '), left: Math.max(0, queue.length - i) });
  };

  const render = () => {
    updateStats();
    const c = queue[i];
    if (!c) {
      area.replaceChildren(h('div.flash-card', h('p', t('cards.done')), h('a.btn', { href: href('/lar') }, t('cards.back'))));
      return;
    }
    const tr = c[lang()] ?? c.en ?? c.sv;
    area.replaceChildren(
      h('div.flash-card',
        h('div.flash-front', h('span.flash-word.medieval', headword(c.lemma, c.homonym)), h('span.muted', posName(c.pos)), wordButton(c.lemma)),
        c.exampleLine && h('p.flash-example.medieval', c.exampleLine, ' ', h('a.muted', { href: href(`/w/${c.exampleWork}/${c.exampleStanza}`) }, `(${stanzaLabel(c.exampleWork, c.exampleStanza)})`)),
        shown
          ? [
              h('p.flash-back', { tabindex: -1 }, tr),
              (c.cognate || c.cognate_hist) && h('p.muted.flash-cognate', `${t('tip.cognate', { lang: langNameInline(cognateLang()) })} `,
                cognateView({ word: c.cognate, note: c.cognate_note, hist_word: c.cognate_hist, hist_period: c.cognate_hist_period }, cognateLang())),
              h('div.flash-buttons',
                h('button.btn', { type: 'button', onclick: () => grade(false) }, t('cards.no')),
                h('button.btn.btn-primary', { type: 'button', onclick: () => grade(true) }, t('cards.yes'))),
            ]
          : h('button.btn.btn-primary', { type: 'button', onclick: () => { shown = true; render(); area.querySelector('.flash-back')?.focus(); } }, t('cards.show')),
      ),
    );
  };
  const grade = ok => {
    gradeCard(queue[i].id, ok);
    if (!ok) queue.push(queue[i]); // fel svar: igen senare i samma pass
    i++;
    shown = false;
    render();
  };

  shell(t('learn.cards'),
    glossNote(),
    h('p', t('cards.intro')),
    stats, area);
  render();
}

// --- Quiz ---------------------------------------------------------------------------

export function quizView() {
  const pool = getQuizPool();
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const area = h('div.flash-area');
  const score = h('p.muted');
  const showScore = () => {
    const q = quizStats();
    score.textContent = t('quiz.score', { r: q.right, t: q.total });
  };
  const next = () => {
    showScore();
    const L = lang();
    const item = pick(pool);
    const answer = item[L] ?? item.en;
    const options = new Set([answer]);
    const sameKind = pool.filter(p => p.pos === item.pos && p[L] && p[L] !== answer);
    if (!answer) return next();
    while (options.size < 4 && sameKind.length) options.add(pick(sameKind)[L]);
    const opts = [...options].sort(() => Math.random() - 0.5);
    const i = item.line.indexOf(item.surface);
    area.replaceChildren(
      h('div.flash-card',
        h('p.muted', stanzaLabel(item.work_id, item.number)),
        h('p.flash-example.medieval', i < 0 ? item.line : [item.line.slice(0, i), h('mark', item.surface), item.line.slice(i + item.surface.length)]),
        h('p', rich(t('quiz.question'), { w: h('strong.medieval', item.norm) })),
        h('div.quiz-options', opts.map(o =>
          h('button.btn', { type: 'button', onclick: e => {
            const ok = o === answer;
            recordQuiz(ok);
            for (const b of area.querySelectorAll('.quiz-options button')) {
              b.disabled = true;
              if (b.textContent === answer) b.classList.add('right');
            }
            if (!ok) e.target.classList.add('wrong');
            area.querySelector('.flash-card').append(
              h('p.muted', `${headword(item.lemma, item.homonym)} – ${posName(item.pos)}${item.morph ? `, ${describeMorph(item.morph).join(', ')}` : ''}${item.cognate ? ` · ${t('tip.cognate', { lang: langNameInline(cognateLang()) })} ${item.cognate}` : ''}`),
              h('button.btn.btn-primary', { type: 'button', onclick: next }, t('common.next')),
            );
            showScore();
          } }, o))),
      ),
    );
  };
  shell(t('learn.quiz'), glossNote(), h('div', { 'aria-live': 'polite' }, score), area);
  next();
}

// --- Memorera -------------------------------------------------------------------------

export function memorizeView({ n }, query = {}) {
  const work = workParam(query);
  const number = Number(n) || 1;
  const s = getStanza(work, number, uiLang());
  if (!s || !s.lines.length) return shell(t('mem.short'), h('p', t('mem.missing')));
  const tokens = s.lines.flatMap((l, li) => l.tokens.map((t, ti) => ({ ...t, li, ti })));
  // Fast slumpordning per strof så att nivåerna bygger på varandra.
  const order = tokens.map((_, i) => i).sort((a, b) => ((a * 7919 + number) % 101) - ((b * 7919 + number) % 101));
  let level = 0;
  const area = h('div.memorize');
  const render = () => {
    const hidden = new Set(order.slice(0, Math.round((tokens.length * level) / 4)));
    area.replaceChildren(
      ...s.lines.map((l, li) =>
        h('div.mem-line.medieval',
          l.tokens.map((t, ti) => {
            const idx = tokens.findIndex(x => x.li === li && x.ti === ti);
            return hidden.has(idx)
              ? h('button.mem-gap', { type: 'button', title: t('mem.reveal'), 'aria-label': t('mem.reveal'), onclick: e => { e.target.replaceWith(h('span.mem-word.revealed', t.surface)); } }, '＿'.repeat(Math.min(6, t.norm.length)))
              : h('span.mem-word', t.surface);
          }).flatMap((x, k) => (k ? [' ', x] : [x])),
        ),
      ),
    );
    levelEl.textContent = t(`mem.level${level}`);
  };
  const levelEl = h('strong');
  const normAudio = s.audio.find(a => a.lang === 'non' && a.layer === 'norm');
  const count = getStanzaCount(work);
  const picker = workPicker(work, w => navigate('/lar/memorera/1', { verk: w }));
  shell(t('mem.title', { n: number }),
    picker && h('div.rv-settings', picker),
    h('div.stanza-nav',
      h('a.icon-btn', { href: number > 1 ? memorizeLink({ work, n: number - 1 }) : null, 'aria-label': t('common.prev') }, icon('left')),
      levelEl,
      h('a.icon-btn', { href: number < count ? memorizeLink({ work, n: number + 1 }) : null, 'aria-label': t('common.next') }, icon('right')),
      h('span.spacer'),
      h('button.btn', { type: 'button', onclick: () => { level = Math.max(0, level - 1); render(); } }, t('mem.easier')),
      h('button.btn.btn-primary', { type: 'button', onclick: () => { level = Math.min(4, level + 1); render(); } }, t('mem.harder')),
      normAudio ? audioFileButton(normAudio.path, t('speech.norse')) : ttsButton('non', 'norm', s.lines.map(l => l.norm).join('\n'), t('speech.norse')),
    ),
    area,
    h('p.muted', rich(t('mem.help', { link: href(`/w/${work}/${number}`) }))),
  );
  render();
}

// --- Uttalsguide -----------------------------------------------------------------------


export function pronunciationView() {
  shell(t('learn.pron'),
    h('p', t('pron.intro')),
    h('div.table-wrap', h('table.source-table.pron-table',
      h('thead', h('tr', h('th', t('pron.letter')), h('th', t('pron.ipa')), h('th', t('pron.desc')), h('th', t('pron.example')))),
      h('tbody', getPronunciation().map(({ letters: l, ipa, desc_key: key, example: ex }) =>
        h('tr',
          h('td.medieval', l),
          h('td', `[${ipa}]`),
          h('td', rich(t(`pron.${key}`))),
          h('td', h('span.medieval', ex), ' ', h('span.muted', toIpa(ex)), ' ', wordButton(ex)),
        ))),
    )),
    h('p.muted', t('pron.note')),
  );
}

// --- Grammatik ---------------------------------------------------------------------------

export function grammarView() {
  const rows = getMorphExamples();
  const byPos = new Map();
  for (const r of rows) {
    if (!byPos.has(r.pos)) byPos.set(r.pos, []);
    byPos.get(r.pos).push(r);
  }
  const order = ['n', 'v', 'a', 'pron', 'num'];
  shell(t('learn.grammar'),
    h('p', t('gram.intro')),
    h('section.group',
      h('h2', t('gram.paradigms')),
      h('p.group-desc', t('gram.paradigmsIntro')),
      h('div.paradigm-grid', getParadigms().map(p => paradigmTable(p))),
    ),
    order.filter(p => byPos.has(p)).map(p =>
      h('section.group',
        h('h2', posName(p)),
        ['n', 'v', 'a', 'pron'].includes(p) && h('p.group-desc', t(`gram.${p}`)),
        h('div.table-wrap', h('table.source-table',
          h('thead', h('tr', h('th', t('gram.form')), h('th', t('gram.count')), h('th', t('gram.examples')))),
          h('tbody', byPos.get(p).slice(0, 40).map(r =>
            h('tr',
              h('td', describeMorph(r.morph).join(', ')),
              h('td', r.n),
              h('td.medieval', (r.forms ?? '').split(',').slice(0, 6).join(', ')),
            ))),
        )),
      ),
    ),
  );
}

// --- Grammatikkurs -----------------------------------------------------------------------

const COURSE = ['nom', 'ack', 'dat', 'gen', 'pl', 'st', 'sv', 'komp', 'sup', 'pres', 'pret', 'konj', 'imp', 'inf', 'pp', 'prp', 'mp', 'neg', '1sg', '2sg'];

export function courseView() {
  const lessons = getCourse(COURSE);
  const mark = (line, surface) => {
    const i = line.indexOf(surface);
    return i < 0 ? line : [line.slice(0, i), h('mark', surface), line.slice(i + surface.length)];
  };
  shell(t('learn.course'),
    h('p', t('course.intro')),
    h('ol.course', lessons.map((x, i) =>
      h('li.group',
        h('h2', h('span.muted', `${t('course.lesson', { i: i + 1 })} · `), describeMorph(x.code).join(', ')),
        h('p', rich(t(`course.${x.code}`))),
        h('p.muted', t('course.stats', { n: x.n, first: x.first })),
        h('ul.course-examples', x.examples.map(e =>
          h('li', h('a', { href: href(`/w/${e.work_id}/${e.number}`) }, e.number), ' ', h('span.medieval', mark(e.line, e.surface)), e.lemma && h('span.muted', ` (${headword(e.lemma, e.homonym)})`)))),
      ))),
  );
}

// --- Vilken strof? -------------------------------------------------------------------------

export function stanzaQuizView(params, query = {}) {
  const work = workParam(query);
  const L = pickLang(STUDY_LANGS);
  const list = getStanzaList(work, L, 'literal').filter(s => s.original && s.translation);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const area = h('div.flash-area');
  const score = h('p.muted');
  const next = () => {
    const q = quizStats();
    score.textContent = t('quiz.score', { r: q.right, t: q.total });
    const item = pick(list);
    const full = getStanza(work, item.number, uiLang()).texts.find(x => x.lang === L && x.layer === 'literal')?.text ?? item.translation;
    const opts = new Set([item]);
    while (opts.size < 4) opts.add(pick(list));
    area.replaceChildren(
      h('div.flash-card',
        h('p', t('quiz.whichStanza')),
        h('blockquote.quiz-text', { lang: L }, full),
        h('div.quiz-options', [...opts].sort(() => Math.random() - 0.5).map(o =>
          h('button.btn.medieval', { type: 'button', dataset: { n: o.number }, onclick: e => {
            const ok = o.number === item.number;
            recordQuiz(ok);
            for (const b of area.querySelectorAll('.quiz-options button')) {
              b.disabled = true;
              if (+b.dataset.n === item.number) b.classList.add('right');
            }
            if (!ok) e.currentTarget.classList.add('wrong');
            area.querySelector('.flash-card').append(
              h('p', h('a', { href: href(`/w/${work}/${item.number}`) }, stanzaLabel(work, item.number))),
              h('button.btn.btn-primary', { type: 'button', onclick: next }, t('common.next')),
            );
            const q2 = quizStats();
            score.textContent = t('quiz.score', { r: q2.right, t: q2.total });
          } }, o.original))),
      ),
    );
  };
  const picker = workPicker(work, w => navigate('/lar/strofquiz', { verk: w }));
  shell(t('learn.stanzaQuiz'), glossNote(), picker && h('div.rv-settings', picker), h('div', { 'aria-live': 'polite' }, score), area);
  next();
}

// --- Para ihop ord ----------------------------------------------------------------------------

export function matchView() {
  const L = lang();
  const deck = getFlashDeck(300).filter(c => c[L]);
  const area = h('div.match-area');
  const round = () => {
    const picked = [];
    while (picked.length < 5) {
      const c = deck[Math.floor(Math.random() * deck.length)];
      if (!picked.includes(c)) picked.push(c);
    }
    let chosen = null;
    let found = 0;
    const left = picked.map(c => h('button.btn.medieval', { type: 'button', dataset: { id: c.id } }, headword(c.lemma, c.homonym)));
    const right = [...picked].sort(() => Math.random() - 0.5).map(c => h('button.btn', { type: 'button', dataset: { id: c.id } }, c[L].split(', ')[0]));
    left.forEach(b => b.addEventListener('click', () => {
      left.forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      chosen = b;
    }));
    right.forEach(b => b.addEventListener('click', () => {
      if (!chosen) return;
      if (chosen.dataset.id === b.dataset.id) {
        for (const x of [chosen, b]) { x.disabled = true; x.classList.remove('active'); x.classList.add('right'); }
        chosen = null;
        if (++found === picked.length) area.append(h('p', { role: 'status' }, t('match.done'), ' ', h('button.btn.btn-primary', { type: 'button', onclick: round }, t('match.again'))));
      } else {
        b.classList.add('wrong');
        setTimeout(() => b.classList.remove('wrong'), 600);
      }
    }));
    area.replaceChildren(h('div.match-cols', h('div.match-col', left), h('div.match-col', right)));
  };
  shell(t('learn.match'), glossNote(), h('p', t('match.intro')), area);
  round();
}

// --- Nordiska språkstadier --------------------------------------------------------------------

export function stagesView() {
  shell(t('learn.stages'),
    h('p.lede', t('stages.intro')),
    ['proto', 'west', 'east', 'gut'].map(b => h('section.group', h('h2', t(`branch.${b}`)), h('p', t(`stages.${b}`)))),
    h('p.muted', t('stages.method')),
    h('p', h('a', { href: href('/kallor') }, t('nav.sources'))),
  );
}
