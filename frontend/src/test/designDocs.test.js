// Docs sync test, two halves.
// Tokens: the `:root` custom properties in design-system/walflow/MASTER.md and frontend/src/index.css must match
// in name and value, so the design system stays the single source of truth.
// Dark theme: the `:root[data-theme="dark"]` block must match the same way, and may only override tokens the light `:root` declares.
// Contrast: text tokens reach WCAG AA (4.5:1) on the surface in both themes.
// Menus: the menu tables of the Drawing and the Catalogue page in the walflow-ui-layout skill must list the same menus
// and item labels, in order, as the command list of that page (commands/commandList.js). A failure means fixing the doc or the code so they agree, never loosening this test.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listCommandsByMenu } from '../commands';

const here = dirname(fileURLToPath(import.meta.url));
const MASTER_PATH = join(here, '..', '..', '..', 'design-system', 'walflow', 'MASTER.md');
const SKILL_PATH = join(here, '..', '..', '..', '.claude', 'skills', 'walflow-ui-layout', 'SKILL.md');
const CSS_PATH = join(here, '..', 'index.css');

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

// Custom properties declared inside every `:root { ... }` block of a CSS text.
function rootTokens(css) {
  const tokens = new Map();
  const text = stripComments(css);
  const blockRe = /:root\s*\{([^}]*)\}/g;
  let block;
  while ((block = blockRe.exec(text)) !== null) {
    const declRe = /(--[\w-]+)\s*:\s*([^;]+);/g;
    let decl;
    while ((decl = declRe.exec(block[1])) !== null) tokens.set(decl[1], decl[2]);
  }
  return tokens;
}

// Only the fenced css code blocks of the markdown count.
function masterCss(md) {
  const blocks = [];
  const fenceRe = /```css\r?\n([\s\S]*?)```/g;
  let m;
  while ((m = fenceRe.exec(md)) !== null) blocks.push(m[1]);
  return blocks.join('\n');
}

// Custom properties of the `:root[data-theme="dark"]` blocks only
function darkTokens(css) {
  const tokens = new Map();
  const text = stripComments(css);
  const blockRe = /:root\[data-theme="dark"\]\s*\{([^}]*)\}/g;
  let block;
  while ((block = blockRe.exec(text)) !== null) {
    const declRe = /(--[\w-]+)\s*:\s*([^;]+);/g;
    let decl;
    while ((decl = declRe.exec(block[1])) !== null) tokens.set(decl[1], decl[2]);
  }
  return tokens;
}

const normalise = (v) => v.replace(/\s+/g, ' ').trim().replace(/#[0-9a-fA-F]{3,8}\b/g, (h) => h.toLowerCase());

describe('design docs sync: tokens', () => {
  it('MASTER.md and index.css declare the same :root tokens with the same values', () => {
    const master = rootTokens(masterCss(readFileSync(MASTER_PATH, 'utf8')));
    const css = rootTokens(readFileSync(CSS_PATH, 'utf8'));
    expect(master.size, 'no :root tokens found in MASTER.md').toBeGreaterThan(0);
    expect(css.size, 'no :root tokens found in index.css').toBeGreaterThan(0);

    const problems = [];
    for (const [name, value] of master) {
      if (!css.has(name)) problems.push(`${name}: MASTER.md ${value.trim()}, missing in index.css`);
      else if (normalise(css.get(name)) !== normalise(value)) {
        problems.push(`${name}: MASTER.md ${value.trim()}, index.css ${css.get(name).trim()}`);
      }
    }
    for (const [name, value] of css) {
      if (!master.has(name)) problems.push(`${name}: index.css ${value.trim()}, missing in MASTER.md`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('design docs sync: dark theme tokens', () => {
  const css = readFileSync(CSS_PATH, 'utf8');

  it('MASTER.md and index.css declare the same dark tokens with the same values', () => {
    const master = darkTokens(masterCss(readFileSync(MASTER_PATH, 'utf8')));
    const dark = darkTokens(css);
    expect(master.size, 'no dark tokens found in MASTER.md').toBeGreaterThan(0);
    expect(dark.size, 'no dark tokens found in index.css').toBeGreaterThan(0);
    const problems = [];
    for (const [name, value] of master) {
      if (!dark.has(name)) problems.push(`${name}: MASTER.md ${value.trim()}, missing in index.css`);
      else if (normalise(dark.get(name)) !== normalise(value)) problems.push(`${name}: MASTER.md ${value.trim()}, index.css ${dark.get(name).trim()}`);
    }
    for (const [name, value] of dark) {
      if (!master.has(name)) problems.push(`${name}: index.css ${value.trim()}, missing in MASTER.md`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('every dark token overrides a token of the light :root', () => {
    const light = rootTokens(css);
    const extra = [...darkTokens(css).keys()].filter((name) => !light.has(name));
    expect(extra, `dark-only tokens: ${extra.join(', ')}`).toEqual([]);
  });
});

// WCAG relative luminance and contrast of two #rrggbb colours
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('design docs sync: text contrast', () => {
  const css = readFileSync(CSS_PATH, 'utf8');
  const light = rootTokens(css);
  const TEXT_TOKENS = [
    '--color-text-primary', '--color-text-secondary', '--color-text-muted', '--color-primary-text', '--color-brand-ink',
    '--color-success-text', '--color-warning-text', '--color-warning-text-strong', '--color-danger-text', '--color-info-text',
  ];

  it('the contrast helper matches the known WCAG values', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  const BACKGROUNDS = ['--color-surface', '--color-surface-hover', '--color-surface-muted', '--color-bg-canvas'];

  it.each([['light', false], ['dark', true]])('text tokens reach 4.5:1 on every text background in the %s theme', (_theme, isDark) => {
    const tokens = isDark ? new Map([...light, ...darkTokens(css)]) : light;
    const problems = [];
    for (const bgName of BACKGROUNDS) {
      const bg = tokens.get(bgName)?.trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(bg || '')) {
        problems.push(`${bgName} is not a #rrggbb colour: ${bg}`);
        continue;
      }
      for (const name of TEXT_TOKENS) {
        const value = tokens.get(name)?.trim();
        if (!/^#[0-9a-fA-F]{6}$/.test(value || '')) continue; // rgba tints are skipped
        const ratio = contrast(value, bg);
        if (ratio < 4.5) problems.push(`${name} ${value} on ${bgName} ${bg}: ${ratio.toFixed(2)}:1`);
      }
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

// Item label as the command list holds it: no shortcut, note, submenu arrow or surrounding space.
const cleanItem = (item) => item
  .replace(/`[^`]*`/g, '')
  .replace(/\([^)]*\)/g, '')
  .replace(/▸/g, '')
  .replace(/\s+/g, ' ')
  .trim();

// `{ File: ['New drawing…', ...] }` from the rows `| **File** | a · b · — · c |` of the table under a heading of the skill.
function docMenus(md, heading) {
  const menus = {};
  // Only the section of one page; other tables in the skill use the same `| **Name** |` row shape
  const start = md.indexOf(heading);
  expect(start, `no "${heading}" section in the skill`).toBeGreaterThan(-1);
  const end = md.indexOf('\n### ', start + 1);
  md = md.slice(start, end === -1 ? undefined : end);
  const rowRe = /^\|\s*\*\*([^*]+)\*\*\s*\|(.*)\|\s*$/gm;
  let m;
  while ((m = rowRe.exec(md)) !== null) {
    menus[m[1].trim()] = m[2].split(' · ').map(cleanItem).filter((i) => i !== '' && i !== '—');
  }
  return menus;
}

// A page's New command has a label that follows the tab; the doc lists its static label (`New entry…`)
describe('design docs sync: menus', () => {
  it.each([
    ['drawing', '### Drawing menus'],
    ['catalogue', '### Catalogue menus'],
  ])('the %s menu table in the walflow-ui-layout skill lists the menus and items of the command list', (page, heading) => {
    const doc = docMenus(readFileSync(SKILL_PATH, 'utf8'), heading);
    const code = Object.fromEntries(Object.entries(listCommandsByMenu(page)).map(([menu, items]) => [menu, items.map((i) => cleanItem(i.label))]));
    expect(Object.keys(doc).length, `no menu rows found under ${heading}`).toBeGreaterThan(0);

    const problems = [];
    if (Object.keys(doc).join(',') !== Object.keys(code).join(',')) {
      problems.push(`menu order: doc ${Object.keys(doc).join(', ')}; code ${Object.keys(code).join(', ')}`);
    }
    for (const menu of new Set([...Object.keys(doc), ...Object.keys(code)])) {
      const d = doc[menu] || [];
      const c = code[menu] || [];
      for (let i = 0; i < Math.max(d.length, c.length); i += 1) {
        if (d[i] !== c[i]) problems.push(`${menu} #${i + 1}: doc ${d[i] ?? '(none)'}; code ${c[i] ?? '(none)'}`);
      }
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});
