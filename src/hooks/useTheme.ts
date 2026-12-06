import { useCallback, useEffect, useState } from 'react';
import { extensionStorage } from '../lib/storage';

const THEME_KEY = 'notesbar-theme';

export function useTheme() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let mounted = true;
    Promise.resolve(extensionStorage.getItem(THEME_KEY))
      .then((saved) => {
        if (!mounted) return;
        const isDark =
          saved === 'dark' ||
          (!saved &&
            window.matchMedia('(prefers-color-scheme: dark)').matches);
        setDark(isDark);
        document.documentElement.classList.toggle('dark', isDark);
      })
      .catch(() => {
        // Ignore storage errors
      });
    return () => {
      mounted = false;
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      Promise.resolve(
        extensionStorage.setItem(THEME_KEY, next ? 'dark' : 'light'),
      ).catch(() => {
        // Ignore storage errors
      });
      return next;
    });
  }, []);

  return { dark, toggleTheme };
}
