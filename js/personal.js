// Personliga data som bara finns i den här webbläsaren: bokmärken, anteckningar och
// flashkortens repetitionsschema (se storage.js).
import { readStore, writeStore } from './storage.js';

const NAME = 'personal.v1';
const data = { bookmarks: {}, notes: {}, cards: {}, quiz: { right: 0, total: 0 }, ...readStore(NAME, {}) };
const persist = () => writeStore(NAME, data);

const key = (work, n) => `${work}/${n}`;

export const isBookmarked = (work, n) => !!data.bookmarks[key(work, n)];
export function toggleBookmark(work, n) {
  const k = key(work, n);
  if (data.bookmarks[k]) delete data.bookmarks[k];
  else data.bookmarks[k] = Date.now();
  persist();
  return !!data.bookmarks[k];
}
export const getNote = (work, n) => data.notes[key(work, n)] ?? '';
export function setNote(work, n, text) {
  const k = key(work, n);
  if (text.trim()) data.notes[k] = text;
  else delete data.notes[k];
  persist();
}
export const listBookmarks = () => Object.keys(data.bookmarks).map(k => k.split('/')).map(([w, n]) => ({ work: w, number: +n }));
export const listNotes = () => Object.entries(data.notes).map(([k, text]) => ({ work: k.split('/')[0], number: +k.split('/')[1], text }));

// --- Flashkort: Leitner-system med fem lådor -------------------------------
// Låda 1 repeteras direkt, låda 5 efter 16 dagar. Rätt svar flyttar upp, fel tillbaka till låda 1.
const INTERVAL_DAYS = [0, 0, 1, 3, 7, 16];
export function cardState(id) {
  return data.cards[id] ?? { box: 0, due: 0 };
}
export function gradeCard(id, correct) {
  const s = cardState(id);
  const box = correct ? Math.min(5, Math.max(1, s.box) + 1) : 1;
  data.cards[id] = { box, due: Date.now() + INTERVAL_DAYS[box] * 86400000 };
  persist();
}
export const cardStats = () => {
  const boxes = [0, 0, 0, 0, 0, 0];
  for (const c of Object.values(data.cards)) boxes[c.box]++;
  return boxes;
};

export function recordQuiz(correct) {
  data.quiz.total++;
  if (correct) data.quiz.right++;
  persist();
  return data.quiz;
}
export const quizStats = () => data.quiz;
