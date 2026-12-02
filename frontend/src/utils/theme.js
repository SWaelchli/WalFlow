// Colour theme: the user's choice (light, dark or system) and the resolved value set on <html data-theme>.
// public/theme-init.js reads the same storage key before first paint, so keep the two in step.

export const THEME_STORAGE_KEY = 'walflow_theme';
export const THEME_CHOICES = ['light', 'dark', 'system'];
export const THEME_LABELS = { light: 'Light', dark: 'Dark', system: 'System' };
export const DEFAULT_THEME = 'light';

const DARK_QUERY = '(prefers-color-scheme: dark)';

export const normalizeTheme = (value) => (THEME_CHOICES.includes(value) ? value : DEFAULT_THEME);

export const readStoredTheme = () => {
  try {
    return normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME; // storage not accessible
  }
};

export const writeStoredTheme = (choice) => {
  try { localStorage.setItem(THEME_STORAGE_KEY, choice); } catch { /* ignore storage errors */ }
};

export const systemPrefersDark = () => {
  try { return !!window.matchMedia?.(DARK_QUERY).matches; } catch { return false; }
};

/** Calls onChange(isDark) whenever the operating system theme changes; returns the unsubscribe function. */
export const subscribeSystemTheme = (onChange) => {
  let query;
  try { query = window.matchMedia?.(DARK_QUERY); } catch { query = null; }
  if (!query?.addEventListener) return () => {};
  const listener = (event) => onChange(event.matches);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

/** 'light' or 'dark' for a choice; 'system' follows the operating system. */
export const resolveTheme = (choice, systemDark) => (
  choice === 'system' ? (systemDark ? 'dark' : 'light') : choice
);

export const applyTheme = (resolved) => {
  document.documentElement.dataset.theme = resolved;
};
