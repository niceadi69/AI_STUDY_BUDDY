import type { QuizAttempt } from '../types/study.ts';

// Identify only untouched records from the original demo seed.
const legacySeeds = [
  { id: 'qa-1', quizTitle: 'Cognitive Psychology Core', subject: 'Cognitive Psychology',
    difficulty: 'medium', scorePercent: 90, correctCount: 9, totalQuestions: 10, durationSeconds: 184, completedAt: '2 hours ago' },
  { id: 'qa-2', quizTitle: 'Neural Networks Checkpoint', subject: 'Computer Science',
    difficulty: 'hard', scorePercent: 80, correctCount: 4, totalQuestions: 5, durationSeconds: 126, completedAt: '2 days ago' },
  { id: 'qa-3', quizTitle: 'ATP & Metabolism Sprint', subject: 'Biology',
    difficulty: 'easy', scorePercent: 92, correctCount: 11, totalQuestions: 12, durationSeconds: 215, completedAt: '4 days ago' },
] as const;

export function isLegacyDemoQuiz(attempt: QuizAttempt): boolean {
  if (attempt.course) return false;
  return legacySeeds.some((seed) =>
    attempt.id === seed.id && attempt.quizTitle === seed.quizTitle && attempt.subject === seed.subject &&
    attempt.difficulty === seed.difficulty && attempt.scorePercent === seed.scorePercent &&
    attempt.correctCount === seed.correctCount && attempt.totalQuestions === seed.totalQuestions &&
    attempt.durationSeconds === seed.durationSeconds && attempt.completedAt === seed.completedAt);
}
