import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuestionBank, validHandoutQuestion, readQuestionBank, writeQuestionBank } from '../src/services/handoutBank.ts';

const question = { type: 'short', difficulty: 'easy', prompt: 'Name the enzyme', options: [],
  answer: 'Rubisco', explanation: 'Rubisco fixes carbon.', evidence: 'Rubisco binds carbon dioxide.' };
test('course bank round trip preserves course association and rejects malformed entries', () => {
  const entry = { id: 'entry', courseId: 'biology', documentId: 'doc', title: 'Review',
    createdAt: '2026-01-01', difficulty: 'easy', questions: [question] };
  assert.ok(validHandoutQuestion(question));
  assert.deepEqual(parseQuestionBank(JSON.stringify([entry, { ...entry, questions: [{}] }])), [entry]);
  assert.deepEqual(parseQuestionBank('{'), []);
});

test('saving and reopening preserves separate course banks', () => {
  const data = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } });
  try {
    const entry = { id: 'one', courseId: 'biology', documentId: 'doc', title: 'Review',
      createdAt: '2026-01-01', difficulty: 'easy', questions: [question] };
    const other = { ...entry, id: 'two', courseId: 'chemistry' };
    writeQuestionBank([entry, other]);
    assert.deepEqual(readQuestionBank().filter((q) => q.courseId === 'biology'), [entry]);
    writeQuestionBank(readQuestionBank().filter((q) => q.id !== 'one'));
    assert.deepEqual(readQuestionBank(), [other]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
