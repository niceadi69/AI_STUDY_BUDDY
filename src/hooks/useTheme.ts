import { useCallback, useEffect } from 'react';
import type { ThemeMode } from '../types/study.ts';
import { useLocalStorage } from './useLocalStorage.ts';

export function useTheme() {
  const [theme, setTheme] = useLocalStorage<ThemeMode>('lumina_theme', 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, [setTheme]);

  return { theme, setTheme, toggleTheme };
}
