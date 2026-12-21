import type { CourseItem } from '../types/study.ts';
import type { StudyProgress } from './studyProgress.ts';

export interface CourseLink { courseId: string; subjectId?: string }
export interface Topic { id: string; name: string; material: string; completed: boolean }
export interface Subject { id: string; name: string; description: string; topics: Topic[] }
export interface Course {
  id: string;
  name: string;
  description: string;
  color: string;
  status: 'active' | 'completed';
  subjects: Subject[];
}
export interface CourseLibrary { version: 1; courses: Course[] }
export const COURSES_KEY = 'lumina_course_library';
export const DEFAULT_COLOR = '#6366f1';

function obj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function validId(value: unknown): value is string { return typeof value === 'string' && value.length > 0; }
function name(value: unknown): value is string { return typeof value === 'string' && !!value.trim(); }
function color(value: unknown): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : DEFAULT_COLOR;
}
export function parseCourses(raw: string | null, legacy: CourseItem[]): CourseLibrary {
  if (raw === null) {
    return { version: 1, courses: legacy.filter((c) => c && validId(c.id) && name(c.name)).map((c) => ({
      id: c.id, name: c.name, description: c.code || '', color: color(c.color), status: 'active',
      subjects: name(c.nextTopic) ? [{ id: c.id + '-subject', name: c.nextTopic, description: '', topics: [] }] : [],
    })) };
  }
  try {
    const data: unknown = JSON.parse(raw);
    if (!obj(data) || data.version !== 1 || !Array.isArray(data.courses)) return { version: 1, courses: [] };
    const courses: Course[] = [];
    for (const c of data.courses as unknown[]) {
      if (!obj(c) || !validId(c.id) || !name(c.name) || courses.some((item) => item.id === c.id)) continue;
      const subjects: Subject[] = [];
      for (const s of (Array.isArray(c.subjects) ? c.subjects : []) as unknown[]) {
        if (!obj(s) || !validId(s.id) || !name(s.name) || subjects.some((item) => item.id === s.id)) continue;
        const topics: Topic[] = [];
        for (const t of (Array.isArray(s.topics) ? s.topics : []) as unknown[]) {
          if (!obj(t) || !validId(t.id) || !name(t.name) || topics.some((item) => item.id === t.id)) continue;
          topics.push({ id: t.id, name: t.name, material: typeof t.material === 'string' ? t.material : '', completed: t.completed === true });
        }
        subjects.push({ id: s.id, name: s.name, description: typeof s.description === 'string' ? s.description : '', topics });
      }
      courses.push({ id: c.id, name: c.name, description: typeof c.description === 'string' ? c.description : '',
        color: color(c.color), status: c.status === 'completed' ? 'completed' : 'active', subjects });
    }
    return { version: 1, courses };
  } catch { return { version: 1, courses: [] }; }
}

export type CourseChange =
  | { type: 'saveCourse'; course: Course }
  | { type: 'deleteCourse'; courseId: string }
  | { type: 'saveSubject'; courseId: string; subject: Subject }
  | { type: 'deleteSubject'; courseId: string; subjectId: string }
  | { type: 'saveTopic'; courseId: string; subjectId: string; topic: Topic }
  | { type: 'deleteTopic'; courseId: string; subjectId: string; topicId: string };

function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  return items.some((x) => x.id === item.id) ? items.map((x) => x.id === item.id ? item : x) : [...items, item];
}
export function changeCourses(library: CourseLibrary, change: CourseChange): CourseLibrary {
  if (change.type === 'saveCourse') return { ...library, courses: upsert(library.courses, change.course) };
  if (change.type === 'deleteCourse') return { ...library, courses: library.courses.filter((c) => c.id !== change.courseId) };
  return { ...library, courses: library.courses.map((c) => {
    if (c.id !== change.courseId) return c;
    if (change.type === 'saveSubject') return { ...c, subjects: upsert(c.subjects, change.subject) };
    if (change.type === 'deleteSubject') return { ...c, subjects: c.subjects.filter((s) => s.id !== change.subjectId) };
    return { ...c, subjects: c.subjects.map((s) => {
      if (s.id !== change.subjectId) return s;
      return { ...s, topics: change.type === 'saveTopic' ? upsert(s.topics, change.topic)
        : s.topics.filter((t) => t.id !== change.topicId) };
    }) };
  }) };
}

export function topicProgress(subjects: Subject[]): number {
  const topics = subjects.flatMap((s) => s.topics);
  return topics.length ? Math.round(topics.filter((t) => t.completed).length / topics.length * 100) : 0;
}
export function validLink(link: CourseLink | null | undefined, courses: Course[]): CourseLink | null {
  const course = courses.find((c) => c.id === link?.courseId);
  if (!course) return null;
  return link?.subjectId && course.subjects.some((s) => s.id === link.subjectId)
    ? { courseId: course.id, subjectId: link.subjectId } : { courseId: course.id };
}
export function courseAnalytics(progress: StudyProgress, courseId: string, subjectId?: string) {
  const matches = (link?: CourseLink) => link?.courseId === courseId && (!subjectId || link.subjectId === subjectId);
  const sessions = progress.sessions.filter((s) => matches(s.course));
  const activity = progress.activity.filter((a) => matches(a.course)).sort((a, b) => b.at - a.at);
  const quizzes = activity.filter((a) => a.type === 'quiz' && typeof a.score === 'number');
  const recent = [
    ...activity.map((a) => ({ id: 'activity:' + a.id, title: a.title, at: a.at })),
    ...sessions.map((s) => ({ id: 'session:' + s.id, title: s.mode === 'chat' ? 'AI Tutor session'
      : s.mode === 'quiz' ? 'Quiz session' : s.mode === 'flashcards' ? 'Flashcard session' : 'Summarizer session', at: s.endedAt })),
  ].sort((a, b) => b.at - a.at);
  return {
    minutes: sessions.reduce((n, s) => n + s.days.reduce((m, d) => m + d.milliseconds, 0), 0) / 60000,
    quizzes: quizzes.length,
    average: quizzes.length ? Math.round(quizzes.reduce((n, q) => n + (q.score ?? 0), 0) / quizzes.length) : null,
    summaries: activity.filter((a) => a.type === 'summarizer').length,
    activity: recent,
  };
}
