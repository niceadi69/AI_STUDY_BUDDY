import type { CourseLink } from './courses.ts';
import { localDate } from './studyProgress.ts';

export type Rating = 'again' | 'hard' | 'good' | 'easy';
export interface Schedule {
  nextReview: string;
  lastReviewed: string | null;
  reviews: number;
  correct: number;
  incorrect: number;
  intervalDays: number;
}
export interface Flashcard { id: string; front: string; back: string; schedule: Schedule }
export interface Deck { id: string; name: string; description: string; course?: CourseLink; cards: Flashcard[] }
export interface ReviewGroup { deckId: string; course?: CourseLink; count: number; correct: number }
export interface ReviewSession { id: string; endedAt: number; groups: ReviewGroup[] }
export interface FlashLibrary { version: 1; decks: Deck[]; sessions: ReviewSession[] }
export const FLASH_KEY = 'lumina_flashcards';

export function dateAfter(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(year, month - 1, day, 12);
  result.setDate(result.getDate() + days);
  return localDate(result);
}
export function newCard(front: string, back: string, now = new Date()): Flashcard {
  return { id: crypto.randomUUID(), front: front.trim(), back: back.trim(), schedule: {
    nextReview: localDate(now), lastReviewed: null, reviews: 0, correct: 0, incorrect: 0, intervalDays: 0,
  } };
}
export function scheduleReview(card: Flashcard, rating: Rating, now = new Date()): Flashcard {
  const s = card.schedule;
  const intervalDays = rating === 'again' ? 0
    : rating === 'hard' ? Math.max(1, Math.round(s.intervalDays * 1.2))
    : rating === 'good' ? Math.max(3, Math.round(s.intervalDays * 2))
    : Math.max(7, Math.round(s.intervalDays * 2.5));
  const today = localDate(now);
  return { ...card, schedule: { nextReview: dateAfter(today, intervalDays), lastReviewed: today,
    reviews: s.reviews + 1, correct: s.correct + Number(rating !== 'again'),
    incorrect: s.incorrect + Number(rating === 'again'), intervalDays } };
}
export function isDue(card: Flashcard, today = localDate(new Date())): boolean {
  return card.schedule.nextReview <= today;
}
export function flashStats(library: FlashLibrary, today = localDate(new Date()), course?: CourseLink) {
  const decks = library.decks.filter((d) => !course || (d.course?.courseId === course.courseId &&
    (!course.subjectId || d.course.subjectId === course.subjectId)));
  const cards = decks.flatMap((d) => d.cards);
  const sessions = library.sessions.filter((s) => !course || s.groups.some((g) =>
    g.course?.courseId === course.courseId && (!course.subjectId || g.course.subjectId === course.subjectId)));
  return { total: cards.length, due: cards.filter((c) => isDue(c, today)).length,
    mastered: cards.filter((c) => c.schedule.intervalDays >= 21).length,
    reviewed: cards.filter((c) => c.schedule.reviews > 0).length,
    reviews: cards.reduce((sum, c) => sum + c.schedule.reviews, 0), sessions };
}
function record(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null; }
function str(v: unknown): v is string { return typeof v === 'string' && !!v.trim(); }
function count(v: unknown): number { return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0; }
function date(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && dateAfter(v, 0) === v;
}
function link(v: unknown): CourseLink | undefined {
  return record(v) && str(v.courseId) ? { courseId: v.courseId, ...(str(v.subjectId) ? { subjectId: v.subjectId } : {}) } : undefined;
}
export function parseFlashcards(raw: string | null): FlashLibrary {
  const empty: FlashLibrary = { version: 1, decks: [], sessions: [] };
  if (!raw) return empty;
  try {
    const data: unknown = JSON.parse(raw);
    if (!record(data) || data.version !== 1 || !Array.isArray(data.decks)) return empty;
    const decks: Deck[] = [];
    for (const d of data.decks as unknown[]) {
      if (!record(d) || !str(d.id) || !str(d.name) || decks.some((x) => x.id === d.id)) continue;
      const cards: Flashcard[] = [];
      for (const c of (Array.isArray(d.cards) ? d.cards : []) as unknown[]) {
        if (!record(c) || !str(c.id) || !str(c.front) || !str(c.back) || cards.some((x) => x.id === c.id)) continue;
        const s = record(c.schedule) ? c.schedule : {};
        cards.push({ id: c.id, front: c.front, back: c.back, schedule: {
          nextReview: date(s.nextReview) ? s.nextReview : localDate(new Date()),
          lastReviewed: date(s.lastReviewed) ? s.lastReviewed : null, reviews: count(s.reviews),
          correct: count(s.correct), incorrect: count(s.incorrect), intervalDays: count(s.intervalDays),
        } });
      }
      decks.push({ id: d.id, name: d.name, description: typeof d.description === 'string' ? d.description : '',
        course: link(d.course), cards });
    }
    const sessions: ReviewSession[] = [];
    for (const s of (Array.isArray(data.sessions) ? data.sessions : []) as unknown[]) {
      if (!record(s) || !str(s.id) || typeof s.endedAt !== 'number' || !Number.isFinite(s.endedAt) ||
        !Array.isArray(s.groups) || sessions.some((x) => x.id === s.id)) continue;
      const groups: ReviewGroup[] = [];
      for (const g of s.groups as unknown[]) {
        if (record(g) && str(g.deckId) && count(g.count)) groups.push({
          deckId: g.deckId, course: link(g.course), count: count(g.count), correct: Math.min(count(g.correct), count(g.count)),
        });
      }
      if (groups.length) sessions.push({ id: s.id, endedAt: s.endedAt, groups });
    }
    return { version: 1, decks, sessions };
  } catch { return empty; }
}
export type FlashChange =
  | { type: 'saveDeck'; deck: Deck }
  | { type: 'deleteDeck'; deckId: string }
  | { type: 'saveCard'; deckId: string; card: Flashcard }
  | { type: 'deleteCard'; deckId: string; cardId: string }
  | { type: 'review'; deckId: string; cardId: string; rating: Rating; now: Date }
  | { type: 'finish'; session: ReviewSession };
export function changeFlashcards(lib: FlashLibrary, action: FlashChange): FlashLibrary {
  if (action.type === 'finish') return lib.sessions.some((s) => s.id === action.session.id) ? lib
    : { ...lib, sessions: [...lib.sessions, action.session] };
  if (action.type === 'deleteDeck') return { ...lib, decks: lib.decks.filter((d) => d.id !== action.deckId) };
  if (action.type === 'saveDeck') {
    const old = lib.decks.find((d) => d.id === action.deck.id);
    const deck = { ...action.deck, cards: old?.cards ?? action.deck.cards };
    return { ...lib, decks: old ? lib.decks.map((d) => d.id === deck.id ? deck : d) : [...lib.decks, deck] };
  }
  return { ...lib, decks: lib.decks.map((d) => {
    if (d.id !== action.deckId) return d;
    if (action.type === 'deleteCard') return { ...d, cards: d.cards.filter((c) => c.id !== action.cardId) };
    if (action.type === 'review') return { ...d, cards: d.cards.map((c) =>
      c.id === action.cardId ? scheduleReview(c, action.rating, action.now) : c) };
    const exists = d.cards.some((c) => c.id === action.card.id);
    return { ...d, cards: exists ? d.cards.map((c) => c.id === action.card.id ? { ...c, front: action.card.front, back: action.card.back } : c)
      : [...d.cards, action.card] };
  }) };
}
