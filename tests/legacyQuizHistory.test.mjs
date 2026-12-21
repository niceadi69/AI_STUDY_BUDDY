import test from 'node:test';
import assert from 'node:assert/strict';
import { isLegacyDemoQuiz } from '../src/services/legacyQuizHistory.ts';

test('hides only the exact legacy demo attempts', () => {
  const seed = { id: 'qa-1', quizTitle: 'Cognitive Psychology Core', subject: 'Cognitive Psychology',
    difficulty: 'medium', scorePercent: 90, correctCount: 9, totalQuestions: 10,
    durationSeconds: 184, completedAt: '2 hours ago' };
  assert.equal(isLegacyDemoQuiz(seed), true);
  assert.equal(isLegacyDemoQuiz({ ...seed, id: 'qa-123456789' }), false);
  assert.equal(isLegacyDemoQuiz({ ...seed, scorePercent: 80 }), false);
  assert.equal(isLegacyDemoQuiz({ ...seed, course: { courseId: 'course-1' } }), false);
  assert.equal(isLegacyDemoQuiz({ ...seed, id: 'qa-123456789', quizTitle: 'UES103 Syllabus 26-27 ODD Quiz' }), false);
});
