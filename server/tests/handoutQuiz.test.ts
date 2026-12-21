import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DocumentStore } from '../src/documents.js';
import {
  groundedQuestions, handoutExcerpts, HandoutSettings, matchHandoutEvidence,
  validateHandoutSource, verifyHandoutSupport, HandoutVerificationError,
} from '../src/handoutQuiz.js';
import { QuizSessionStore } from '../src/quizStore.js';
import { handoutFixture, handoutText, structuredHandoutFixture } from './handoutFixtures.js';

test('handout formats share the existing document processing and provide usable excerpts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'handout-test-'));
  try {
    const store = new DocumentStore(root);
    for (const format of ['pdf', 'docx', 'txt'] as const) {
      const doc = await store.upload('Biology.' + format, handoutFixture(format), { courseId: 'biology' });
      assert.equal(doc.status, 'ready', doc.error);
      const result = await store.text(doc.id);
      assert.ok(result);
      assert.match(result.text, /Rubisco/);
      const excerpts = handoutExcerpts(result.text, 'Calvin cycle');
      assert.ok(validateHandoutSource(excerpts, 5));
    }
    const empty = await store.upload('empty.txt', Buffer.from('   '));
    assert.equal(empty.status, 'error');
    await assert.rejects(store.upload('bad.pdf', Buffer.from('unreadable')));
    assert.equal(validateHandoutSource(handoutExcerpts('Too short'), 1), false);
    assert.equal(handoutExcerpts(handoutText, 'nonexistent chapter').length, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('structured PDF, DOCX and TXT retain matchable headings, bullets and table text', async () => {
  const root = await mkdtemp(join(tmpdir(), 'handout-layout-'));
  try {
    const store = new DocumentStore(root);
    for (const format of ['pdf', 'docx', 'txt'] as const) {
      const doc = await store.upload('Structured.' + format, structuredHandoutFixture(format));
      assert.equal(doc.status, 'ready', format + ': ' + (doc.error ?? ''));
      const result = await store.text(doc.id);
      assert.ok(result);
      const excerpts = handoutExcerpts(result.text);
      assert.ok(matchHandoutEvidence('Chlorophyll absorbs mainly red and blue light in chloroplasts', excerpts), format);
      assert.ok(matchHandoutEvidence('Photosynthesis converts light energy into chemical energy', excerpts), format);
      assert.match(result.text, /Thylakoid membranes/);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('matches typography and line wraps while preserving source wording and mathematical distinctions', () => {
  const source = ['The efﬁcient photo-\nsynthesis process\n• Uses light energy.\nTemperature is −3 degrees.'];
  const match = matchHandoutEvidence('The efficient photosynthesis process Uses light energy', source);
  assert.ok(match);
  assert.match(match, /efﬁcient/);
  assert.equal(matchHandoutEvidence('Temperature is +3 degrees', source), null);
  assert.equal(matchHandoutEvidence('The efficient photosynthesis process creates oxygen', source), null);
  assert.ok(matchHandoutEvidence('Café cells produce energy', ['Cafe\u0301 cells produce energy.']));
  assert.ok(matchHandoutEvidence('Cells absorb light and produce energy',
    ['- Cells absorb light\n- and produce energy.']));
});

test('accepts paraphrased questions with anchored evidence and requires semantic verdicts', () => {
  const settings = HandoutSettings.parse({ documentId: '123e4567-e89b-42d3-a456-426614174000',
    questionCount: 1, difficulty: 'medium', questionType: 'short' });
  const question = { type: 'short', difficulty: 'medium', prompt: 'Where does carbon fixation occur in chloroplasts?',
    options: [], answer: 'Stroma', explanation: 'The Calvin cycle takes place in the stroma.',
    evidence: 'The Calvin cycle takes place in the chloroplast stroma.' };
  const questions = groundedQuestions({ questions: [question] }, handoutExcerpts(handoutText), settings);
  assert.equal(questions[0].prompt, question.prompt);
  verifyHandoutSupport({ verdicts: [{ index: 0, supported: true }] }, 1);
  assert.throws(() => verifyHandoutSupport({ verdicts: [{ index: 0, supported: false }] }, 1),
    (error: unknown) => error instanceof HandoutVerificationError && error.reason === 'support');
  assert.throws(() => verifyHandoutSupport({ verdicts: [{ index: 1, supported: true }] }, 1));
  assert.throws(() => groundedQuestions({ questions: [{ ...question,
    evidence: 'Carbon fixation takes place in the nucleus.' }] }, handoutExcerpts(handoutText), settings));
});

test('validates settings and rejects unsupported or repeated generated questions', () => {
  const settings = HandoutSettings.parse({ documentId: '123e4567-e89b-42d3-a456-426614174000',
    questionCount: 1, difficulty: 'easy', questionType: 'tf' });
  const q = { type: 'tf', difficulty: 'easy', prompt: 'Does chlorophyll absorb light?',
    options: ['True', 'False'], answer: 'True', explanation: 'Chlorophyll absorbs red and blue light.',
    evidence: 'Chlorophyll absorbs mainly red and blue light in chloroplasts.' };
  const excerpts = handoutExcerpts(handoutText);
  assert.equal(groundedQuestions({ questions: [q] }, excerpts, settings).length, 1);
  assert.throws(() => groundedQuestions({ questions: [{ ...q, evidence: 'This fact does not occur in the handout.' }] }, excerpts, settings));
  assert.throws(() => groundedQuestions({ questions: [q] }, excerpts, { ...settings, difficulty: 'hard' }));
  assert.throws(() => groundedQuestions({ questions: [q, q] }, excerpts, { ...settings, questionCount: 2 }));
  assert.throws(() => groundedQuestions({ questions: [q, { ...q, prompt: 'Does chlorophyll capture light?' }] },
    excerpts, { ...settings, questionCount: 2, questionType: 'mixed' }));
  for (const difficulty of ['easy', 'medium', 'hard', 'mixed']) {
    for (const questionCount of [1, 5, 15]) assert.ok(HandoutSettings.safeParse({ ...settings, difficulty, questionCount }).success);
  }
});

test('handout sessions grade multiple choice, true false and short answers and retry missed', () => {
  const store = new QuizSessionStore();
  const quiz = store.create({ title: 'Handout', subject: 'Biology', difficulty: 'mixed', model: 'test', questions: [
    { type: 'mcq', prompt: 'Where are light reactions?', options: ['Stroma', 'Thylakoid', 'Nucleus', 'Cytosol'], correctIndex: 1, answer: 'Thylakoid', explanation: 'In thylakoids.' },
    { type: 'tf', prompt: 'Plants absorb light.', options: ['True', 'False'], correctIndex: 0, answer: 'True', explanation: 'Chlorophyll absorbs light.' },
    { type: 'short', prompt: 'Name the enzyme.', options: [], correctIndex: -1, answer: 'Rubisco', explanation: 'Rubisco fixes carbon.' },
  ] });
  assert.ok(!('answer' in quiz.questions[2]));
  const answers = { 'q-1': 1, 'q-2': 1, 'q-3': ' rubisco. ' };
  const result = store.grade(quiz.quizId, answers, 30);
  assert.equal(result?.correctCount, 2);
  assert.equal(result?.results[2].correctAnswer, 'Rubisco');
  assert.equal(store.retry(quiz.quizId, answers, true)?.questions.length, 1);
});
