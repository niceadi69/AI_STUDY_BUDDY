import crypto from 'node:crypto';
import type { QuizDifficulty } from './validation.js';

export interface StoredQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  type?: 'mcq' | 'tf' | 'short';
  answer?: string;
}

export interface PublicQuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  type?: 'mcq' | 'tf' | 'short';
}

export interface StoredQuizSession {
  quizId: string;
  title: string;
  subject: string;
  difficulty: QuizDifficulty | 'mixed';
  model: string;
  createdAt: number;
  expiresAt: number;
  questions: StoredQuizQuestion[];
}

export interface PublicQuizSession {
  quizId: string;
  title: string;
  subject: string;
  difficulty: QuizDifficulty | 'mixed';
  questionCount: number;
  model: string;
  provider: 'groq';
  createdAt: string;
  questions: PublicQuizQuestion[];
}

export interface GradedQuestionResult {
  id: string;
  prompt: string;
  options: string[];
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  type?: 'mcq' | 'tf' | 'short';
  selectedText?: string;
  correctAnswer?: string;
}

export type QuizAnswer = number | string;
function isCorrectAnswer(q: StoredQuizQuestion, answer: QuizAnswer | undefined): boolean {
  if (q.type === 'short') {
    const normalize = (s: string) => s.trim().toLocaleLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
    return typeof answer === 'string' && !!q.answer && normalize(answer) === normalize(q.answer);
  }
  return typeof answer === 'number' && answer === q.correctIndex;
}

export interface QuizGradeResult {
  quizId: string;
  title: string;
  subject: string;
  difficulty: QuizDifficulty | 'mixed';
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  scorePercent: number;
  performanceMessage: string;
  durationSeconds: number;
  results: GradedQuestionResult[];
}

const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_SESSIONS = 500;

function getPerformanceMessage(scorePercent: number): string {
  if (scorePercent === 100) return 'Perfect score! You have mastered these study notes.';
  if (scorePercent >= 90) return 'Outstanding work! You have an excellent command of this material.';
  if (scorePercent >= 75) return 'Strong performance! Review the few missed explanations to lock it in.';
  if (scorePercent >= 55) return 'Good foundation! Focus on the incorrect answers below and retry.';
  return 'Great diagnostic attempt! Review each explanation carefully and try again.';
}

/**
 * In-memory quiz session store keeping answer keys exclusively on the server.
 * Note: Sessions clear on server restart and are not shared across multiple server instances.
 * For production scaling, back this interface with Redis or a persistent database.
 */
export class QuizSessionStore {
  private readonly sessions = new Map<string, StoredQuizSession>();

  private pruneExpired(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        this.sessions.delete(id);
      }
    }
  }

  public create(params: {
    title: string;
    subject: string;
    difficulty: QuizDifficulty | 'mixed';
    model: string;
    questions: Omit<StoredQuizQuestion, 'id'>[];
  }): PublicQuizSession {
    this.pruneExpired();

    // Bound memory by evicting the oldest session when at capacity
    if (this.sessions.size >= MAX_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value;
      if (oldestKey) this.sessions.delete(oldestKey);
    }

    const quizId = crypto.randomUUID();
    const now = Date.now();
    const storedQuestions: StoredQuizQuestion[] = params.questions.map((q, idx) => ({
      id: `q-${idx + 1}`,
      prompt: q.prompt,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      ...(q.type ? { type: q.type, answer: q.answer } : {}),
    }));

    const session: StoredQuizSession = {
      quizId,
      title: params.title,
      subject: params.subject,
      difficulty: params.difficulty,
      model: params.model,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
      questions: storedQuestions,
    };

    this.sessions.set(quizId, session);

    // Explicitly strip correctIndex and explanation before sending to the client
    return {
      quizId: session.quizId,
      title: session.title,
      subject: session.subject,
      difficulty: session.difficulty,
      questionCount: session.questions.length,
      model: session.model,
      provider: 'groq',
      createdAt: new Date(session.createdAt).toISOString(),
      questions: session.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        ...(q.type ? { type: q.type } : {}),
      })),
    };
  }

  public retry(quizId: string, answers: Record<string, QuizAnswer>, missedOnly: boolean): PublicQuizSession | null {
    this.pruneExpired();
    const session = this.sessions.get(quizId);
    if (!session) return null;
    const questions = missedOnly
      ? session.questions.filter((q) => !isCorrectAnswer(q, answers[q.id]))
      : session.questions;
    if (!questions.length) return null;
    return this.create({
      title: missedOnly ? session.title + ' (Missed Review)' : session.title,
      subject: session.subject,
      difficulty: session.difficulty,
      model: session.model,
      questions,
    });
  }

  public grade(
    quizId: string,
    submittedAnswers: Record<string, QuizAnswer>,
    durationSeconds: number,
  ): QuizGradeResult | null {
    this.pruneExpired();
    const session = this.sessions.get(quizId);
    if (!session) return null;

    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const results: GradedQuestionResult[] = session.questions.map((q) => {
      const rawSelected = submittedAnswers[q.id];
      const hasValidAnswer =
        typeof rawSelected === 'number' &&
        Number.isInteger(rawSelected) &&
        rawSelected >= 0 &&
        rawSelected <= 3;

      const selectedIndex = hasValidAnswer && typeof rawSelected === 'number' && q.type !== 'short' &&
        rawSelected < q.options.length ? rawSelected : null;
      const selectedText = q.type === 'short' && typeof rawSelected === 'string' ? rawSelected : undefined;
      const isCorrect = isCorrectAnswer(q, q.type === 'short' ? selectedText : selectedIndex ?? undefined);

      if (selectedIndex === null && !selectedText?.trim()) {
        unansweredCount += 1;
        incorrectCount += 1;
      } else if (isCorrect) {
        correctCount += 1;
      } else {
        incorrectCount += 1;
      }

      return {
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        selectedIndex,
        correctIndex: q.correctIndex,
        isCorrect,
        explanation: q.explanation,
        ...(q.type ? { type: q.type } : {}),
        ...(q.type === 'short' ? { selectedText: selectedText ?? '', correctAnswer: q.answer } : {}),
      };
    });

    const totalQuestions = session.questions.length;
    const scorePercent = Math.round((correctCount / Math.max(1, totalQuestions)) * 100);
    const clampedDuration = Math.max(1, Math.min(7200, Math.round(durationSeconds)));

    return {
      quizId: session.quizId,
      title: session.title,
      subject: session.subject,
      difficulty: session.difficulty,
      totalQuestions,
      correctCount,
      incorrectCount,
      unansweredCount,
      scorePercent,
      performanceMessage: getPerformanceMessage(scorePercent),
      durationSeconds: clampedDuration,
      results,
    };
  }
}
