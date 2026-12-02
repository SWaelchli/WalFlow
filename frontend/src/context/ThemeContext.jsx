import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  DEFAULT_THEME,
  normalizeTheme,
  readStoredTheme,
  writeStoredTheme,
  systemPrefersDark,
  subscribeSystemTheme,
  resolveTheme,
  applyTheme,
} from '../utils/theme';

const ThemeContext = createContext({
  theme: DEFAULT_THEME,
  resolvedTheme: 'light',
  setTheme: () => {},
});

/** theme is the choice (light, dark, system); resolvedTheme is what is shown (light or dark). */
export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStoredTheme);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const resolvedTheme = resolveTheme(theme, systemDark);

  useEffect(() => subscribeSystemTheme(setSystemDark), []);
  useEffect(() => { applyTheme(resolvedTheme); }, [resolvedTheme]);

  const setTheme = useCallback((choice) => {
    const next = normalizeTheme(choice);
    writeStoredTheme(next); // cache for theme-init.js, which sets the theme before first paint
    setThemeState(next);
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/* eslint-disable-next-line react-refresh/only-export-components */
export const useTheme = () => useContext(ThemeContext);
