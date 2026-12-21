import test from 'node:test';
import assert from 'node:assert/strict';
import { FlashcardGenerateSchema, FlashcardResponseSchema } from '../server/src/validation.ts';
import {
  changeFlashcards, dateAfter, flashStats, isDue, newCard, parseFlashcards, scheduleReview,
} from '../src/services/flashcards.ts';

const day = new Date(2026, 2, 8, 12);
test('ratings schedule local calendar dates and record recall', () => {
  const card = newCard('Question', 'Answer', day);
  for (const [rating, interval] of [['again', 0], ['hard', 1], ['good', 3], ['easy', 7]]) {
    const next = scheduleReview(card, rating, day);
    assert.equal(next.schedule.intervalDays, interval);
    assert.equal(next.schedule.nextReview, dateAfter('2026-03-08', interval));
    assert.equal(next.schedule.lastReviewed, '2026-03-08');
    assert.equal(next.schedule.reviews, 1);
    assert.equal(next.schedule.correct, Number(rating !== 'again'));
    assert.equal(next.schedule.incorrect, Number(rating === 'again'));
    assert.equal(isDue(next, '2026-03-08'), rating === 'again');
  }
  assert.equal(dateAfter('2026-12-31', 1), '2027-01-01');
  assert.equal(dateAfter('2028-02-28', 1), '2028-02-29');
  const easy = scheduleReview(card, 'easy', day);
  assert.equal(scheduleReview(easy, 'easy', day).schedule.intervalDays, 18);
});

test('deck and card CRUD, reviews and persistence preserve associations', () => {
  let lib = parseFlashcards(null);
  const card = newCard('Q', 'A', day);
  const deck = { id: 'd', name: 'Cells', description: '', course: { courseId: 'c', subjectId: 's' }, cards: [] };
  lib = changeFlashcards(lib, { type: 'saveDeck', deck });
  lib = changeFlashcards(lib, { type: 'saveCard', deckId: 'd', card });
  lib = changeFlashcards(lib, { type: 'saveCard', deckId: 'd', card: { ...card, front: 'Edited' } });
  lib = changeFlashcards(lib, { type: 'review', deckId: 'd', cardId: card.id, rating: 'good', now: day });
  const session = { id: 'r', endedAt: +day, groups: [{ deckId: 'd', course: deck.course, count: 1, correct: 1 }] };
  lib = changeFlashcards(lib, { type: 'finish', session });
  lib = changeFlashcards(lib, { type: 'finish', session });
  assert.equal(lib.sessions.length, 1);
  assert.equal(lib.decks[0].cards[0].front, 'Edited');
  assert.deepEqual(parseFlashcards(JSON.stringify(lib)), lib);
  const stats = flashStats(lib, '2026-03-08', { courseId: 'c', subjectId: 's' });
  assert.equal(stats.total, 1);
  assert.equal(stats.reviewed, 1);
  assert.equal(stats.due, 0);
  assert.equal(stats.sessions.length, 1);
  assert.equal(flashStats(lib, '2026-03-08', { courseId: 'other' }).total, 0);
  lib = changeFlashcards(lib, { type: 'deleteCard', deckId: 'd', cardId: card.id });
  assert.equal(lib.decks[0].cards.length, 0);
  lib = changeFlashcards(lib, { type: 'deleteDeck', deckId: 'd' });
  assert.equal(lib.decks.length, 0);
});

test('malformed and outdated storage is handled safely', () => {
  assert.equal(parseFlashcards('{bad').decks.length, 0);
  assert.equal(parseFlashcards('{"version":9,"decks":[]}').decks.length, 0);
  const lib = parseFlashcards(JSON.stringify({ version: 1, decks: [
    null, { id: 'd', name: 'Deck', cards: [null, { id: 'c', front: 'Q', back: 'A', schedule: { nextReview: '2026-99-99', reviews: -1 } }] },
  ] }));
  assert.equal(lib.decks.length, 1);
  assert.equal(lib.decks[0].cards[0].schedule.reviews, 0);
  assert.match(lib.decks[0].cards[0].schedule.nextReview, /^\d{4}-\d{2}-\d{2}$/);
});

test('generation validates note length, count and card shape', () => {
  assert.equal(FlashcardGenerateSchema.safeParse({ notes: 'short', count: 5 }).success, false);
  assert.equal(FlashcardGenerateSchema.safeParse({ notes: 'Study notes about retrieval practice.', count: 7 }).success, false);
  assert.equal(FlashcardGenerateSchema.safeParse({ notes: 'Study notes about retrieval practice.', count: 5 }).success, true);
  assert.equal(FlashcardResponseSchema.safeParse({ cards: [{ front: 'Question', back: '' }] }).success, false);
  assert.equal(FlashcardResponseSchema.safeParse({ cards: [{ front: 'Question', back: 'Answer' }] }).success, true);
});
