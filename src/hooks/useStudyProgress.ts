import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavRoute, QuizAttempt } from '../types/study.ts';
import { StudyClock } from '../services/studyClock.ts';
import type { CourseLink } from '../services/courses.ts';
import {
  deriveProgress, emptyProgress, parseProgress, PROGRESS_KEY, quizEntry,
  type StudyProgress,
} from '../services/studyProgress.ts';

function readProgress(): StudyProgress {
  try { return parseProgress(window.localStorage.getItem(PROGRESS_KEY)); }
  catch { return emptyProgress(); }
}

export function useStudyProgress(route: Exclude<NavRoute, 'planner' | 'documents'>, course: CourseLink | null) {
  const [progress, setProgress] = useState(readProgress);
  const current = useRef(progress);
  const [now, setNow] = useState(() => new Date());
  const update = useCallback((change: (value: StudyProgress) => StudyProgress) => {
    // Merge with the latest stored ledger so a second tab cannot overwrite completed sessions.
    const stored = readProgress();
    const previous = current.current;
    const merged: StudyProgress = {
      version: 1,
      sessions: [...new Map([...previous.sessions, ...stored.sessions].map((s) => [s.id, s])).values()],
      quizzes: [...new Map([...previous.quizzes, ...stored.quizzes].map((q) => [q.id, q])).values()],
      summaries: [...new Set([...previous.summaries, ...stored.summaries])],
      activity: [...new Map([...previous.activity, ...stored.activity].map((a) => [a.id, a])).values()],
    };
    const next = change(merged);
    current.current = next;
    try { window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next)); } catch { /* Keep in memory. */ }
    setProgress(next);
  }, []);

  const saveSession = useCallback((session: import('../services/studyProgress.ts').StudySession) => {
    update((p) => ({ ...p, sessions: [...p.sessions.filter((s) => s.id !== session.id), session] }));
  }, [update]);
  const [clock] = useState(() => new StudyClock());
  useEffect(() => { clock.setSaver(saveSession); }, [clock, saveSession]);

  useEffect(() => {
    if (route === 'dashboard') return;
    let focused = document.hasFocus();
    const visible = () => !document.hidden && focused;
    const start = () => { if (visible()) clock.activity(route, Date.now(), course ?? undefined); };
    const onActivity = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('main')) start();
    };
    const onFocus = () => { focused = true; start(); };
    const onBlur = () => { clock.finish(Date.now()); focused = false; };
    const onVisibility = () => {
      if (document.hidden) clock.finish(Date.now());
      else start();
    };
    const onPageHide = () => clock.finish(Date.now());
    start();
    const timer = window.setInterval(() => clock.tick(Date.now()), 1000);
    const checkpoint = window.setInterval(() => clock.checkpoint(), 15_000);
    const events = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'] as const;
    for (const event of events) window.addEventListener(event, onActivity, { passive: true });
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(checkpoint);
      for (const event of events) window.removeEventListener(event, onActivity);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      clock.finish(Date.now());
    };
    // Course identity changes end the previous timed session.
    // eslint dependencies use the stable link supplied by App.
  }, [route, clock, course]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PROGRESS_KEY) {
        const next = readProgress();
        current.current = next;
        setProgress(next);
      }
    };
    window.addEventListener('storage', onStorage);
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => { window.removeEventListener('storage', onStorage); window.clearInterval(timer); };
  }, []);

  const complete = useCallback(() => clock.complete(Date.now()), [clock]);
  const recordQuiz = useCallback((attempt: QuizAttempt) => {
    complete();
    update((p) => ({ ...p, quizzes: [...p.quizzes.filter((q) => q.id !== attempt.id), quizEntry(attempt)] }));
  }, [complete, update]);
  const recordSummary = useCallback((id: string) => {
    complete();
    update((p) => ({ ...p, summaries: [...new Set([...p.summaries, id])] }));
  }, [complete, update]);

  const recordActivity = useCallback((type: 'chat' | 'summarizer' | 'quiz', id: string, title: string,
    link: CourseLink | null, score?: number) => {
    if (!link) return;
    update((p) => ({ ...p, activity: [
      ...p.activity.filter((a) => a.id !== id),
      { id, type, title, at: Date.now(), course: link, score },
    ] }));
  }, [update]);

  return { progress, stats: deriveProgress(progress, now), complete, recordQuiz, recordSummary, recordActivity };
}
