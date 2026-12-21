import test from 'node:test';
import assert from 'node:assert/strict';
import { splitNotes } from '../src/services/notesChunks.ts';
import { parseCourses } from '../src/services/courses.ts';
import { parseFlashcards } from '../src/services/flashcards.ts';
import { parsePlanner } from '../src/services/planner.ts';
import { parseProgress } from '../src/services/studyProgress.ts';
import { parseQuestionBank } from '../src/services/handoutBank.ts';

test('long notes split into bounded sections without losing words', () => {
  const notes = Array.from({ length: 100 }, (_, i) => 'Section ' + i + ' explains a concept.').join('\n');
  const chunks = splitNotes(notes, 150);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 150));
  assert.equal(chunks.join(' ').replace(/\s+/g, ' '), notes.replace(/\s+/g, ' '));
  assert.deepEqual(splitNotes('  ', 100), []);
  assert.throws(() => splitNotes('text', 0));
});

test('new libraries and progress contain no seeded user records', () => {
  assert.deepEqual(parseCourses(null, []).courses, []);
  assert.deepEqual(parseFlashcards(null).decks, []);
  assert.deepEqual(parsePlanner(null).tasks, []);
  assert.deepEqual(parsePlanner(null).goals, []);
  assert.deepEqual(parseProgress(null).sessions, []);
  assert.deepEqual(parseQuestionBank(null), []);
});
