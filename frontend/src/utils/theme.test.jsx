import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import {
  THEME_STORAGE_KEY, normalizeTheme, readStoredTheme, writeStoredTheme, resolveTheme, applyTheme,
} from './theme';
import { ThemeProvider, useTheme } from '../context/ThemeContext';

// Minimal matchMedia: `dark` is the OS state, emit() simulates the OS switching
function stubOs(dark) {
  const listeners = new Set();
  const state = { dark, listeners, emit(next) { state.dark = next; listeners.forEach((fn) => fn({ matches: next })); } };
  const query = {
    get matches() { return state.dark; },
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn),
  };
  window.matchMedia = vi.fn(() => query);
  return state;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete window.matchMedia;
});

describe('theme helpers', () => {
  it.each([
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['system', true, 'dark'],
    ['system', false, 'light'],
  ])('resolveTheme(%s, osDark=%s) is %s', (choice, osDark, expected) => {
    expect(resolveTheme(choice, osDark)).toBe(expected);
  });

  it.each([
    ['light', 'light'], ['dark', 'dark'], ['system', 'system'],
    ['Dark', 'light'], ['auto', 'light'], ['', 'light'], [null, 'light'], [undefined, 'light'],
  ])('normalizeTheme(%s) is %s', (value, expected) => {
    expect(normalizeTheme(value)).toBe(expected);
  });

  it('stores the choice under walflow_theme and reads it back; a missing or invalid value reads as light', () => {
    expect(readStoredTheme()).toBe('light');
    ['dark', 'system', 'light'].forEach((choice) => {
      writeStoredTheme(choice);
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(choice);
      expect(readStoredTheme()).toBe(choice);
    });
    localStorage.setItem(THEME_STORAGE_KEY, 'neon');
    expect(readStoredTheme()).toBe('light');
  });

  it('applyTheme sets data-theme on the html element', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    applyTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});

describe('ThemeProvider', () => {
  const Probe = () => {
    const { theme, resolvedTheme, setTheme } = useTheme();
    return (
      <>
        <span data-testid="state">{`${theme}|${resolvedTheme}`}</span>
        <button type="button" onClick={() => setTheme('dark')}>dark</button>
      </>
    );
  };
  const state = () => screen.getByTestId('state').textContent;

  it('follows the operating system live while on system, and stops following on an explicit choice', () => {
    const os = stubOs(false);
    localStorage.setItem(THEME_STORAGE_KEY, 'system');
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(state()).toBe('system|light');
    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => os.emit(true));
    expect(state()).toBe('system|dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    act(() => screen.getByText('dark').click());
    act(() => os.emit(false));
    expect(state()).toBe('dark|dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('defaults to light without a stored choice and removes its OS listener on unmount', () => {
    const os = stubOs(true);
    const { unmount } = render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(state()).toBe('light|light');
    expect(os.listeners.size).toBe(1);
    unmount();
    expect(os.listeners.size).toBe(0);
  });
});
