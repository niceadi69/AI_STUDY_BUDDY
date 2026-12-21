import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyPlanner, parsePlanner, PLANNER_KEY, type Planner } from '../services/planner.ts';

export function usePlanner() {
  const [planner, setPlanner] = useState(() => {
    try { return parsePlanner(window.localStorage.getItem(PLANNER_KEY)); } catch { return emptyPlanner(); }
  });
  const current = useRef(planner);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== PLANNER_KEY) return;
      current.current = parsePlanner(event.newValue);
      setPlanner(current.current);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const update = useCallback((change: (p: Planner) => Planner) => {
    let previous = current.current;
    try {
      const raw = window.localStorage.getItem(PLANNER_KEY);
      if (raw !== null) {
        try {
          const data = JSON.parse(raw);
          if (data?.version === 1 && Array.isArray(data.tasks) && Array.isArray(data.goals)) previous = parsePlanner(raw);
          else window.localStorage.setItem(PLANNER_KEY + '_backup', raw);
        } catch { window.localStorage.setItem(PLANNER_KEY + '_backup', raw); }
      }
      const next = change(previous);
      window.localStorage.setItem(PLANNER_KEY, JSON.stringify(next));
      current.current = next; setPlanner(next); setStorageError(false);
    } catch {
      current.current = change(previous); setPlanner(current.current); setStorageError(true);
    }
  }, []);
  return { planner, update, storageError };
}
