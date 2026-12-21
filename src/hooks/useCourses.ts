import { useCallback, useEffect, useRef, useState } from 'react';
import { changeCourses, COURSES_KEY, parseCourses, type CourseChange } from '../services/courses.ts';
import type { CourseItem } from '../types/study.ts';

export function useCourses(legacy: CourseItem[]) {
  const [library, setLibrary] = useState(() => {
    try { return parseCourses(window.localStorage.getItem(COURSES_KEY), Array.isArray(legacy) ? legacy : []); }
    catch { return parseCourses(null, []); }
  });
  const current = useRef(library);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(COURSES_KEY) === null) {
        window.localStorage.setItem(COURSES_KEY, JSON.stringify(current.current));
      }
    } catch { /* Storage may be unavailable. */ }
    const sync = (event: StorageEvent) => {
      if (event.key !== COURSES_KEY) return;
      const next = parseCourses(event.newValue, []);
      current.current = next;
      setLibrary(next);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const change = useCallback((action: CourseChange) => {
    let previous = current.current;
    try {
      const raw = window.localStorage.getItem(COURSES_KEY);
      if (raw !== null) {
        try {
          const data = JSON.parse(raw) as { version?: unknown; courses?: unknown } | null;
          if (!data || data.version !== 1 || !Array.isArray(data.courses)) {
            window.localStorage.setItem(COURSES_KEY + '_backup', raw);
          }
        } catch {
          window.localStorage.setItem(COURSES_KEY + '_backup', raw);
        }
        previous = parseCourses(raw, []);
      }
    } catch { /* Keep the in-memory library. */ }
    const next = changeCourses(previous, action);
    current.current = next;
    try { window.localStorage.setItem(COURSES_KEY, JSON.stringify(next)); } catch { /* Keep in memory. */ }
    setLibrary(next);
  }, []);
  return { courses: library.courses, change };
}
