import type { QuizDifficulty, QuizSourceMode } from '../types/study.ts';
import { parseHandoutQuestions, type HandoutDifficulty, type HandoutQuestion, type HandoutSettings } from './handoutBank.ts';

export interface PublicQuestion {
  id: string;
  prompt: string;
  options: string[];
  type?: 'mcq' | 'tf' | 'short';
}
export type QuizAnswer = number | string;

export interface PublicQuiz {
  quizId: string;
  title: string;
  subject: string;
  difficulty: QuizDifficulty | 'mixed';
  questions: PublicQuestion[];
  sourceMode: QuizSourceMode;
}

export interface GradedQuiz {
  title: string;
  subject: string;
  difficulty: QuizDifficulty | 'mixed';
  scorePercent: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  performanceMessage: string;
  results: (PublicQuestion & {
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
    selectedText?: string;
    correctAnswer?: string;
  })[];
}

const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function question(value: unknown): value is PublicQuestion {
  return record(value) && typeof value.id === 'string' && !!value.id &&
    typeof value.prompt === 'string' && !!value.prompt &&
    (value.type === undefined || value.type === 'mcq' || value.type === 'tf' || value.type === 'short') &&
    Array.isArray(value.options) && (value.type === 'short' ? value.options.length === 0 :
      value.options.length >= 2 && value.options.length <= 4) &&
    value.options.every((option: unknown) => typeof option === 'string' && !!option);
}

function difficulty(value: unknown): value is QuizDifficulty | 'mixed' {
  return value === 'easy' || value === 'medium' || value === 'hard' || value === 'mixed';
}

function invalid(): never {
  throw new Error('The server returned an invalid quiz response. Please try again.');
}

async function post(path: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error('Cannot reach the quiz server. Check that the backend is running and try again.');
  }
  let data: unknown;
  try { data = await response.json(); } catch { invalid(); }
  if (!response.ok) {
    throw new Error(record(data) && typeof data.error === 'string'
      ? data.error : 'Quiz request failed. Please try again.');
  }
  return data;
}

function parseQuiz(data: unknown, sourceMode: QuizSourceMode): PublicQuiz {
  if (!record(data) || typeof data.quizId !== 'string' || !data.quizId ||
    typeof data.title !== 'string' || typeof data.subject !== 'string' ||
    !difficulty(data.difficulty) || !Array.isArray(data.questions) || !data.questions.length ||
    !data.questions.every(question) ||
    new Set(data.questions.map((q: PublicQuestion) => q.id)).size !== data.questions.length) invalid();
  return {
    quizId: data.quizId, title: data.title, subject: data.subject, difficulty: data.difficulty,
    sourceMode, questions: data.questions.map((q: PublicQuestion) => ({
      id: q.id, prompt: q.prompt, options: q.options, ...(q.type ? { type: q.type } : {}),
    })),
  };
}

export async function generateQuiz(
  input: { notes: string; title: string; difficulty: QuizDifficulty; questionCount: number },
  signal?: AbortSignal,
): Promise<PublicQuiz> {
  return parseQuiz(await post('/api/quiz/generate', input, signal), 'notes');
}

export async function submitQuiz(
  quiz: PublicQuiz, answers: Record<string, QuizAnswer>, durationSeconds: number, signal?: AbortSignal,
): Promise<GradedQuiz> {
  const data = await post('/api/quiz/' + encodeURIComponent(quiz.quizId) + '/submit',
    { answers, durationSeconds: Math.min(7200, durationSeconds) }, signal);
  if (!record(data) || data.quizId !== quiz.quizId || typeof data.title !== 'string' ||
    typeof data.subject !== 'string' || !difficulty(data.difficulty) ||
    typeof data.scorePercent !== 'number' || !Number.isFinite(data.scorePercent) ||
    data.scorePercent < 0 || data.scorePercent > 100 ||
    typeof data.correctCount !== 'number' || !Number.isInteger(data.correctCount) ||
    typeof data.totalQuestions !== 'number' || data.totalQuestions !== quiz.questions.length ||
    data.correctCount < 0 || data.correctCount > data.totalQuestions ||
    typeof data.durationSeconds !== 'number' || !Number.isFinite(data.durationSeconds) ||
    typeof data.performanceMessage !== 'string' || !Array.isArray(data.results) ||
    data.results.length !== quiz.questions.length) invalid();
  const results = data.results.map((r: unknown) => {
    if (!question(r) || !record(r) || typeof r.correctIndex !== 'number' ||
      !Number.isInteger(r.correctIndex) || (r.type === 'short'
        ? r.correctIndex !== -1 || typeof r.correctAnswer !== 'string' || typeof r.selectedText !== 'string'
        : r.correctIndex < 0 || r.correctIndex >= r.options.length) ||
      !(r.selectedIndex === null || (typeof r.selectedIndex === 'number' &&
        Number.isInteger(r.selectedIndex) && r.selectedIndex >= 0 && r.selectedIndex < r.options.length)) ||
      typeof r.isCorrect !== 'boolean' || typeof r.explanation !== 'string') invalid();
    return { ...r, correctIndex: r.correctIndex, selectedIndex: r.selectedIndex,
      selectedText: typeof r.selectedText === 'string' ? r.selectedText : undefined,
      correctAnswer: typeof r.correctAnswer === 'string' ? r.correctAnswer : undefined,
      isCorrect: r.isCorrect, explanation: r.explanation };
  });
  if (results.some((r, i) => r.id !== quiz.questions[i].id)) invalid();
  return { title: data.title, subject: data.subject, difficulty: data.difficulty,
    scorePercent: data.scorePercent, correctCount: data.correctCount,
    totalQuestions: data.totalQuestions, durationSeconds: data.durationSeconds,
    performanceMessage: data.performanceMessage, results };
}

export async function retryQuiz(
  quiz: PublicQuiz, answers: Record<string, QuizAnswer>, missedOnly: boolean, signal?: AbortSignal,
): Promise<PublicQuiz> {
  return parseQuiz(await post('/api/quiz/' + encodeURIComponent(quiz.quizId) + '/retry',
    { answers, missedOnly }, signal), quiz.sourceMode);
}

export async function startHandoutQuiz(
  title: string, subject: string, difficulty: HandoutDifficulty,
  questions: HandoutQuestion[], signal?: AbortSignal,
): Promise<PublicQuiz> {
  return parseQuiz(await post('/api/quiz/from-handout', { title, subject, difficulty, questions }, signal), 'handout');
}

export async function generateHandoutQuiz(
  settings: HandoutSettings, signal?: AbortSignal,
): Promise<HandoutQuestion[]> {
  const data = await post('/api/quiz/handout', settings, signal);
  if (!record(data)) invalid();
  const questions = parseHandoutQuestions(data.questions);
  if (questions.length !== settings.questionCount) invalid();
  return questions;
}
