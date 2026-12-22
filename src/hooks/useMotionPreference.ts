import { useEffect, useState } from 'react';

const FOCUS_MODE_KEY = 'ai-pulse-focus-mode';

export function useMotionPreference() {
  const [focusMode, setFocusMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(FOCUS_MODE_KEY);
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    try {
      localStorage.setItem(FOCUS_MODE_KEY, String(focusMode));
    } catch {
      // ignore
    }
  }, [focusMode]);

  return {
    focusMode,
    toggleFocusMode: () => setFocusMode((v) => !v),
  };
}
