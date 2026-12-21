import type { Course, CourseLink } from './courses.ts';
import { dateAfter, isDue, type FlashLibrary } from './flashcards.ts';
import { localDate, type StudyProgress } from './studyProgress.ts';
import type { QuizAttempt } from '../types/study.ts';

export const PLANNER_KEY = 'lumina_study_planner';
export type Priority = 'high' | 'normal' | 'low';
export type TaskStatus = 'pending' | 'completed' | 'skipped';
export interface Goal { courseId: string; subjectId?: string; priority: Priority; deadline?: string }
export interface PlanTask {
  id: string; source: string; title: string; date: string; minutes: number;
  priority: Priority; status: TaskStatus; course?: CourseLink; kind: 'topic' | 'quiz' | 'flashcards' | 'custom';
  manual?: boolean;
}
export interface Planner {
  version: 1; weeklyMinutes: number; goals: Goal[]; tasks: PlanTask[];
}
export interface Candidate {
  id: string; title: string; minutes: number; priority: Priority; course?: CourseLink;
  kind: Exclude<PlanTask['kind'], 'custom'>; deadline?: string;
}
export interface Slot { id: string; date: string }
export const emptyPlanner = (): Planner => ({ version: 1, weeklyMinutes: 600, goals: [], tasks: [] });
export function validDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dateAfter(value, 0) === value;
}
export function weekDates(today = localDate(new Date())): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const monday = dateAfter(today, -((new Date(y, m - 1, d, 12).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => dateAfter(monday, i));
}
export function actualMinutes(progress: StudyProgress, dates: string[]): number {
  const set = new Set(dates);
  return progress.sessions.reduce((n, s) => n + s.days.reduce((sum, d) =>
    sum + (set.has(d.date) ? d.milliseconds / 60000 : 0), 0), 0);
}
function obj(v: unknown): v is Record<string, unknown> { return typeof v === 'object' && v !== null; }
function priority(v: unknown): v is Priority { return v === 'high' || v === 'normal' || v === 'low'; }
function courseLink(v: unknown): CourseLink | undefined {
  return obj(v) && typeof v.courseId === 'string' && v.courseId ? {
    courseId: v.courseId, ...(typeof v.subjectId === 'string' && v.subjectId ? { subjectId: v.subjectId } : {}),
  } : undefined;
}
export function parsePlanner(raw: string | null): Planner {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!obj(v) || v.version !== 1) return emptyPlanner();
    const goals: Goal[] = [];
    for (const g of Array.isArray(v.goals) ? v.goals as unknown[] : []) {
      const link = courseLink(g);
      if (link && obj(g) && priority(g.priority) && !goals.some((x) =>
        x.courseId === link.courseId && x.subjectId === link.subjectId)) {
        goals.push({ ...link, priority: g.priority, deadline: validDate(g.deadline) ? g.deadline : undefined });
      }
    }
    const tasks: PlanTask[] = [];
    for (const t of Array.isArray(v.tasks) ? v.tasks as unknown[] : []) {
      if (!obj(t) || typeof t.id !== 'string' || !t.id || typeof t.source !== 'string' || !t.source ||
        typeof t.title !== 'string' || !t.title.trim() || !validDate(t.date) ||
        typeof t.minutes !== 'number' || !Number.isInteger(t.minutes) || t.minutes < 1 || t.minutes > 480 ||
        !priority(t.priority) || !['pending', 'completed', 'skipped'].includes(String(t.status)) ||
        !['topic', 'quiz', 'flashcards', 'custom'].includes(String(t.kind)) ||
        tasks.some((x) => x.id === t.id || x.source === t.source)) continue;
      tasks.push({ id: t.id, source: t.source, title: t.title, date: t.date, minutes: t.minutes,
        priority: t.priority, status: t.status as TaskStatus, kind: t.kind as PlanTask['kind'],
        course: courseLink(t.course), manual: t.manual === true });
    }
    return { version: 1, weeklyMinutes: typeof v.weeklyMinutes === 'number' && Number.isInteger(v.weeklyMinutes) &&
      v.weeklyMinutes >= 15 && v.weeklyMinutes <= 3360 ? v.weeklyMinutes : 600, goals, tasks };
  } catch { return emptyPlanner(); }
}

export function recommendations(courses: Course[], flash: FlashLibrary, quizzes: QuizAttempt[], progress: StudyProgress,
  planner: Planner, today: string): Candidate[] {
  const ranked: { candidate: Candidate; weight: number }[] = [];
  const add = (id: string, title: string, kind: Candidate['kind'], minutes: number, course: CourseLink | undefined,
    base: number) => {
    if (planner.tasks.some((t) => t.source === id && t.status !== 'pending')) return;
    const goal = planner.goals.find((g) => g.courseId === course?.courseId && g.subjectId === course?.subjectId)
      ?? planner.goals.find((g) => g.courseId === course?.courseId && !g.subjectId);
    const deadline = goal?.deadline ?? planner.goals.find((g) => g.courseId === course?.courseId && !g.subjectId)?.deadline;
    const urgency = deadline ? deadline <= today ? 30 : deadline <= dateAfter(today, 7) ? 20 : 0 : 0;
    const weight = base + urgency + (goal?.priority === 'high' ? 15 : goal?.priority === 'low' ? -10 : 0);
    ranked.push({ candidate: { id, title, kind, minutes, course, deadline: kind === 'flashcards' ? today : deadline,
      priority: weight >= 75 ? 'high' : weight >= 45 ? 'normal' : 'low' }, weight });
  };
  for (const deck of flash.decks) {
    const due = deck.cards.filter((c) => isDue(c, today)).length;
    const pending = planner.tasks.some((t) => t.status === 'pending' && t.source.startsWith('flash:' + deck.id + ':') &&
      t.source !== 'flash:' + deck.id + ':' + today);
    if (due && !pending) add('flash:' + deck.id + ':' + today, 'Review ' + deck.name + ' flashcards', 'flashcards',
      Math.min(30, Math.max(5, Math.ceil(due / 5) * 5)), deck.course, 80);
  }
  const recorded = new Set(progress.quizzes.map((q) => q.id));
  const latestQuizzes = new Map<string, QuizAttempt>();
  for (const q of quizzes.filter((q) => recorded.has(q.id) && Number.isFinite(Date.parse(q.completedAt)))
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))) {
    const key = (q.course?.courseId ?? '') + ':' + (q.course?.subjectId ?? '') + ':' + q.quizTitle.toLowerCase();
    if (!latestQuizzes.has(key)) latestQuizzes.set(key, q);
  }
  for (const quiz of [...latestQuizzes.values()].filter((q) => q.scorePercent < 70)) {
    add('quiz:' + quiz.id, 'Revisit ' + quiz.quizTitle, 'quiz', 20, quiz.course, 65 + (70 - quiz.scorePercent) / 5);
  }
  for (const course of courses.filter((c) => c.status === 'active')) {
    for (const subject of course.subjects) for (const topic of subject.topics.filter((t) => !t.completed)) {
      const recent = progress.sessions.some((s) => s.course?.courseId === course.id && s.course.subjectId === subject.id &&
        s.endedAt >= new Date(dateAfter(today, -7) + 'T00:00:00').getTime());
      add('topic:' + course.id + ':' + subject.id + ':' + topic.id, 'Study ' + topic.name, 'topic', 25,
        { courseId: course.id, subjectId: subject.id }, recent ? 40 : 50);
    }
  }
  return ranked.sort((a, b) => b.weight - a.weight || a.candidate.id.localeCompare(b.candidate.id))
    .slice(0, 60).map((x) => x.candidate);
}

// Existing pending recommendations in this week can be replaced. Custom and resolved tasks remain.
export function planningContext(planner: Planner, progress: StudyProgress, today: string, daily: number) {
  const week = weekDates(today);
  const dates = week.filter((d) => d >= today);
  const retained = planner.tasks.filter((t) => !(dates.includes(t.date) && t.kind !== 'custom' && !t.manual && t.status === 'pending'));
  const capacity = Object.fromEntries(dates.map((d) => [d, Math.max(0, daily -
    Math.ceil(actualMinutes(progress, [d])) - retained.filter((t) => t.date === d && t.status === 'pending')
      .reduce((n, t) => n + t.minutes, 0))]));
  const remaining = Math.max(0, planner.weeklyMinutes - Math.ceil(actualMinutes(progress, week)) -
    retained.filter((t) => week.includes(t.date) && t.status === 'pending').reduce((n, t) => n + t.minutes, 0));
  return { retained, dates, capacity, remaining };
}
export function validateSlots(value: unknown, candidates: Candidate[], dates: string[],
  capacity: Record<string, number>, remaining: number): Slot[] | null {
  if (!Array.isArray(value) || value.length > candidates.length) return null;
  const used = new Set<string>();
  const totals: Record<string, number> = {};
  let total = 0;
  const slots: Slot[] = [];
  for (const s of value as unknown[]) {
    if (!obj(s) || typeof s.id !== 'string' || typeof s.date !== 'string' || !dates.includes(s.date) || used.has(s.id)) return null;
    const c = candidates.find((x) => x.id === s.id);
    if (!c) return null;
    used.add(s.id); total += c.minutes; totals[s.date] = (totals[s.date] ?? 0) + c.minutes;
    if (total > remaining || totals[s.date] > capacity[s.date] || (c.deadline && s.date > c.deadline && c.deadline >= dates[0])) return null;
    slots.push({ id: s.id, date: s.date });
  }
  return slots;
}
export function fallbackSlots(candidates: Candidate[], dates: string[], capacity: Record<string, number>, remaining: number): Slot[] {
  const available = { ...capacity };
  const slots: Slot[] = [];
  for (const c of candidates) {
    const day = dates.filter((d) => available[d] >= c.minutes && (!c.deadline || d <= c.deadline || c.deadline < dates[0]))
      .sort((a, b) => (capacity[a] - available[a]) / Math.max(1, capacity[a]) -
        (capacity[b] - available[b]) / Math.max(1, capacity[b]) || a.localeCompare(b))[0];
    if (!day || remaining < c.minutes) continue;
    slots.push({ id: c.id, date: day }); available[day] -= c.minutes; remaining -= c.minutes;
  }
  return slots;
}
export function applySlots(retained: PlanTask[], candidates: Candidate[], slots: Slot[]): PlanTask[] {
  const sources = new Set(retained.map((t) => t.source));
  return [...retained, ...slots.flatMap((s) => {
    const c = candidates.find((x) => x.id === s.id);
    if (!c || sources.has(c.id)) return [];
    sources.add(c.id);
    return [{ id: crypto.randomUUID(), source: c.id, title: c.title, date: s.date, minutes: c.minutes,
      priority: c.priority, status: 'pending' as const, course: c.course, kind: c.kind }];
  })];
}
