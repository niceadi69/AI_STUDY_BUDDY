import type { NavRoute, QuizAttempt, StudyStats } from '../types/study.ts';
import type { CourseLink } from './courses.ts';

export type StudyMode = Exclude<NavRoute, 'dashboard' | 'planner' | 'documents'>;
export interface StudyDay { date: string; milliseconds: number }
export interface StudySession {
  id: string;
  mode: StudyMode;
  endedAt: number;
  days: StudyDay[];
  meaningful: boolean;
  course?: CourseLink;
}
export interface StudyActivity {
  id: string;
  type: StudyMode;
  title: string;
  at: number;
  course: CourseLink;
  score?: number;
}
export interface StudyProgress {
  version: 1;
  sessions: StudySession[];
  quizzes: { id: string; score: number }[];
  summaries: string[];
  activity: StudyActivity[];
}

export const PROGRESS_KEY = 'lumina_study_progress';
export const IDLE_MS = 60_000;
export const MEANINGFUL_MS = 30_000;

export function formatStudyTime(minutes: number): string {
  const seconds = Math.max(0, Math.floor(minutes * 60));
  if (minutes > 0 && seconds === 0) return '<1 sec';
  if (seconds < 60) return seconds + ' sec';
  const wholeMinutes = Math.floor(seconds / 60);
  if (wholeMinutes < 60) return wholeMinutes + ' min';
  return Math.floor(wholeMinutes / 60) + 'h ' + (wholeMinutes % 60) + 'm';
}

export function localDate(value: number | Date): string {
  const date = new Date(value);
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') +
    '-' + String(date.getDate()).padStart(2, '0');
}

function shiftDay(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

export function emptyProgress(): StudyProgress {
  return { version: 1, sessions: [], quizzes: [], summaries: [], activity: [] };
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function link(value: unknown): value is CourseLink {
  return object(value) && typeof value.courseId === 'string' && !!value.courseId &&
    (value.subjectId === undefined || typeof value.subjectId === 'string');
}

// Ignore legacy totals and salvage only valid entries from this version.
export function parseProgress(raw: string | null): StudyProgress {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!object(value) || value.version !== 1) return emptyProgress();
    const sessions = Array.isArray(value.sessions) ? value.sessions.filter((s: unknown): s is StudySession =>
      object(s) && typeof s.id === 'string' && !!s.id &&
      (s.mode === 'chat' || s.mode === 'summarizer' || s.mode === 'quiz' || s.mode === 'flashcards') &&
      typeof s.endedAt === 'number' && Number.isFinite(s.endedAt) &&
      typeof s.meaningful === 'boolean' && Array.isArray(s.days) && s.days.length > 0 &&
      s.days.every((d: unknown) => object(d) && typeof d.date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(d.date) && typeof d.milliseconds === 'number' &&
        Number.isFinite(d.milliseconds) && d.milliseconds > 0)) : [];
    const quizzes = Array.isArray(value.quizzes) ? value.quizzes.filter(
      (q: unknown): q is StudyProgress['quizzes'][number] => object(q) &&
        typeof q.id === 'string' && typeof q.score === 'number' &&
        Number.isFinite(q.score) && q.score >= 0 && q.score <= 100,
    ) : [];
    return {
      version: 1,
      sessions: [...new Map(sessions.map((s: StudySession) => [s.id, {
        ...s, course: link(s.course) ? s.course : undefined,
      }])).values()],
      quizzes: [...new Map(quizzes.map((q: StudyProgress['quizzes'][number]) => [q.id, q])).values()],
      summaries: Array.isArray(value.summaries)
        ? [...new Set(value.summaries.filter((id: unknown): id is string => typeof id === 'string'))] : [],
      activity: Array.isArray(value.activity) ? [...new Map(value.activity.filter(
        (a: unknown): a is StudyActivity => object(a) && typeof a.id === 'string' &&
          (a.type === 'chat' || a.type === 'summarizer' || a.type === 'quiz' || a.type === 'flashcards') &&
          typeof a.title === 'string' && typeof a.at === 'number' && Number.isFinite(a.at) &&
          link(a.course) && (a.score === undefined || (typeof a.score === 'number' && a.score >= 0 && a.score <= 100)),
      ).map((a: StudyActivity) => [a.id, a])).values()] : [],
    };
  } catch {
    return emptyProgress();
  }
}

// Split elapsed time at local midnight, including daylight-saving transitions.
export function addInterval(days: StudyDay[], start: number, end: number): void {
  while (start < end) {
    const date = new Date(start);
    const midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    const stop = Math.min(end, midnight);
    if (stop <= start) break;
    const key = localDate(date);
    const existing = days.find((day) => day.date === key);
    if (existing) existing.milliseconds += stop - start;
    else days.push({ date: key, milliseconds: stop - start });
    start = stop;
  }
}

export function deriveProgress(progress: StudyProgress, now: Date): StudyStats & { totalMinutes: number } {
  const totals = new Map<string, number>();
  const meaningful = new Set<string>();
  for (const session of progress.sessions) {
    for (const day of session.days) {
      totals.set(day.date, (totals.get(day.date) ?? 0) + day.milliseconds);
      if (session.meaningful) meaningful.add(day.date);
    }
  }
  const today = localDate(now);
  let cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!meaningful.has(today)) cursor = shiftDay(cursor, -1);
  let streakDays = 0;
  while (meaningful.has(localDate(cursor))) {
    streakDays++;
    cursor = shiftDay(cursor, -1);
  }
  const monday = shiftDay(now, -((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
  return {
    totalMinutes: [...totals.values()].reduce((a, b) => a + b, 0) / 60_000,
    todayMinutes: (totals.get(today) ?? 0) / 60_000,
    streakDays,
    weeklyHours: week.map((day) => (totals.get(localDate(day)) ?? 0) / 3_600_000),
    weeklyLabels: week.map((day) => day.toLocaleDateString('en-US', { weekday: 'short' })),
    notesSummarized: progress.summaries.length,
    flashcardsReviewed: 0,
    quizzesCompleted: progress.quizzes.length,
    averageQuizScore: progress.quizzes.length
      ? Math.round(progress.quizzes.reduce((sum, q) => sum + q.score, 0) / progress.quizzes.length) : 0,
  };
}

export function quizEntry(attempt: QuizAttempt): StudyProgress['quizzes'][number] {
  return { id: attempt.id, score: attempt.scorePercent };
}
