import { useCallback, useEffect, useRef, useState } from 'react';
import { changeFlashcards, FLASH_KEY, parseFlashcards, type FlashChange } from '../services/flashcards.ts';

export function useFlashcards() {
  const [library, setLibrary] = useState(() => {
    try { return parseFlashcards(window.localStorage.getItem(FLASH_KEY)); }
    catch { return parseFlashcards(null); }
  });
  const current = useRef(library);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== FLASH_KEY) return;
      const next = parseFlashcards(event.newValue);
      current.current = next;
      setLibrary(next);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const change = useCallback((action: FlashChange) => {
    let previous = current.current;
    try {
      const raw = window.localStorage.getItem(FLASH_KEY);
      if (raw !== null) {
        let valid = false;
        try { const value = JSON.parse(raw); valid = value?.version === 1 && Array.isArray(value.decks); } catch { /* Back up malformed data. */ }
        if (!valid) window.localStorage.setItem(FLASH_KEY + '_backup', raw);
        else previous = parseFlashcards(raw);
      }
      const next = changeFlashcards(previous, action);
      window.localStorage.setItem(FLASH_KEY, JSON.stringify(next));
      current.current = next;
      setLibrary(next);
      setStorageError(false);
    } catch {
      const next = changeFlashcards(previous, action);
      current.current = next;
      setLibrary(next);
      setStorageError(true);
    }
  }, []);
  return { library, change, storageError };
}
