// Static guard for canvas nodes (MASTER.md "Canvas values"): node files carry no colours or font sizes of their own.
// Values go through NodeReadout and states through StatusBadge; colour and size come from CSS classes and tokens.
// The inspector Results views (components/details) follow the same rules, and they take numbers from the unit
// context formatters (no toFixed) and never use weight 800. Readout labels carry no trailing colon.
// A failure means moving the style into index.css, never loosening this test.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseColourRoles } from './colourRoles';

const here = dirname(fileURLToPath(import.meta.url));
const NODES_DIR = join(here, '..', 'nodes');
const DETAILS_DIR = join(here, '..', 'components', 'details');

const COLOUR_RULES = [
  { name: 'hex colour', re: /#[0-9a-fA-F]{3,8}\b/ },
  { name: 'rgb/rgba colour', re: /\brgba?\s*\(/ },
];

const RULES = [
  ...COLOUR_RULES,
  // style property or JSX attribute with a numeric size; `data.fontSize` (a data field) has no `:` or `=` after it
  { name: 'numeric fontSize', re: /\bfontSize\s*(?::|=)\s*(?:\{\s*)?['"]?\d/ },
];

// Extra rules for the inspector Results views only
const DETAILS_RULES = [
  { name: 'toFixed (use the unit context formatters)', re: /\.toFixed\(/ },
  { name: 'font weight 800', re: /\bfont-?[wW]eight\s*(?::|=)\s*(?:\{\s*)?['"]?800\b/ },
];

// A literal `label` (NodeReadout row) that ends in a colon, e.g. label: 'Flow:'
const LABEL_COLON = { name: 'readout label ends in a colon', re: /\blabel\s*(?::|=)\s*\{?\s*(['"`])[^'"`]*:\s*\1/ };

const check = (rules) => (line) => rules.filter((r) => r.re.test(line)).map((r) => r.name);
const violations = check(RULES);
const detailsViolations = check([...RULES, ...DETAILS_RULES]);
const nodeViolations = check([...RULES, LABEL_COLON]);

describe('style guard: matcher', () => {
  it.each([
    ["color: '#fff'", ['hex colour']],
    ['stroke="#1A2B3C4D"', ['hex colour']],
    ["background: 'rgb(1, 2, 3)'", ['rgb/rgba colour']],
    ["fill: 'rgba(0,0,0,0.5)'", ['rgb/rgba colour']],
    ['style={{ fontSize: 10 }}', ['numeric fontSize']],
    ["fontSize: '10px'", ['numeric fontSize']],
    ['<text fontSize="9">', ['numeric fontSize']],
    ['<text fontSize={9}>', ['numeric fontSize']],
    ['const textClass = TEXT_CLASSES[data.fontSize] || TEXT_CLASSES.md;', []],
    ["fontSize: 'var(--text-sm)'", []],
    ["color: 'var(--color-text)'", []],
    ['<StatusBadge kind="danger">OFF</StatusBadge>', []],
  ])('classifies %s', (line, expected) => {
    expect(violations(line)).toEqual(expected);
  });
});

describe('style guard: matcher for details views and readout labels', () => {
  it.each([
    ['value.toFixed(2)', ['toFixed (use the unit context formatters)']],
    ["fontWeight: 800", ['font weight 800']],
    ["style={{ fontWeight: '800' }}", ['font weight 800']],
    ["fontWeight: 600", []],
    ["stroke: '#abc'", ['hex colour']],
    ['<Row value={formatPressurePa(p)} />', []],
  ])('details rule classifies %s', (line, expected) => {
    expect(detailsViolations(line)).toEqual(expected);
  });

  it.each([
    ["{ label: 'Flow:', value: q }", ['readout label ends in a colon']],
    ['{ label: "ΔP :", value: q }', ['readout label ends in a colon']],
    ["{ label: 'ΔP', value: q }", []],
    ["{ label: 'Set 10:30', value: q }", []],
    ["{ label: `Flow ${x}:`, value: q }", ['readout label ends in a colon']],
    ["{ value: q, unit: 'bar:' }", []],
  ])('node label rule classifies %s', (line, expected) => {
    expect(nodeViolations(line)).toEqual(expected);
  });
});

const PANELS_DIR = join(here, '..', 'components', 'panels');
const SYMBOLS_DIR = join(here, '..', 'components', 'symbols');

const SCANS = [
  { dir: NODES_DIR, label: 'nodes', rules: nodeViolations, what: 'colour literal, numeric fontSize or readout label colon' },
  { dir: DETAILS_DIR, label: 'components/details', rules: detailsViolations, what: 'colour literal, numeric fontSize, toFixed or weight 800' },
  // Only the panels already cleaned up are listed; do not widen to the whole folder
  { dir: PANELS_DIR, label: 'components/panels', rules: violations, what: 'colour literal or numeric fontSize', only: ['MeasurementsTable.jsx'] },
  // Palette symbols: colours come from design tokens only (hex and rgb/rgba rules, nothing else)
  { dir: SYMBOLS_DIR, label: 'components/symbols', rules: check(COLOUR_RULES), what: 'colour literal' },
];

describe('style guard: real source files', () => {
  it.each(SCANS)('no $label source file has a $what', ({ dir, label, rules, only }) => {
    const files = readdirSync(dir).filter((f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f) && (!only || only.includes(f)));
    expect(files.length, `no source files found in ${label}`).toBeGreaterThan(0);
    const problems = [];
    for (const file of files) {
      readFileSync(join(dir, file), 'utf8').split(/\r?\n/).forEach((line, i) => {
        for (const rule of rules(line)) problems.push(`${label}/${file}:${i + 1}: ${rule}: ${line.trim()}`);
      });
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

// Dark theme (MASTER.md "Dark Theme"): no colour literals anywhere in components, and brand-dark is a fill only.
const SRC_DIR = join(here, '..');
const CSS_PATH = join(SRC_DIR, 'index.css');
const MASTER_PATH = join(SRC_DIR, '..', '..', 'design-system', 'walflow', 'MASTER.md');
// The computed heatmap colours are the only literals allowed, and only as hsl()
const HSL_ALLOWED = ['edges/PipeEdge.jsx', 'components/overlays/HeatmapLegend.jsx'];
const ANY_COLOUR_RULES = [
  ...COLOUR_RULES,
  { name: 'hsl/hsla colour', re: /\bhsla?\s*\(/ },
];
// `#8209;` of an HTML entity is no colour
const withoutEntities = (line) => line.replace(/&#x?[0-9a-fA-F]+;/g, '');
const colourViolations = (line, file) => {
  const text = withoutEntities(line);
  return ANY_COLOUR_RULES
    .filter((r) => !(r.name === 'hsl/hsla colour' && HSL_ALLOWED.includes(file)))
    .filter((r) => r.re.test(text)).map((r) => r.name);
};
// Custom properties declared in the `:root` blocks of a stylesheet
const rootTokens = (css) => {
  const tokens = new Map();
  for (const block of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/:root\s*\{([^}]*)\}/g)) {
    for (const decl of block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) tokens.set(decl[1], decl[2]);
  }
  return tokens;
};

function sourceFiles(dir, base = '') {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) return e.name === 'test' ? [] : sourceFiles(join(dir, e.name), rel);
    return /\.jsx?$/.test(e.name) && !/\.test\.jsx?$/.test(e.name) ? [rel] : [];
  });
}

describe('style guard: colour literals in components', () => {
  it.each([
    ["color: '#fff'", 'a.jsx', ['hex colour']],
    ['<path fill="rgba(0,0,0,.2)" />', 'a.jsx', ['rgb/rgba colour']],
    ["color: 'hsl(10, 90%, 46%)'", 'a.jsx', ['hsl/hsla colour']],
    ["return `hsl(${hue}, 90%, 46%)`;", 'edges/PipeEdge.jsx', []],
    ["fill: '#fff'", 'edges/PipeEdge.jsx', ['hex colour']],
    ['outside ISO 5167&#8209;2 range', 'a.jsx', []],
    ["color: 'var(--color-text-primary)'", 'a.jsx', []],
  ])('classifies %s in %s', (line, file, expected) => {
    expect(colourViolations(line, file)).toEqual(expected);
  });

  it('no component or utility source file holds a hex, rgb(a) or hsl(a) colour literal', () => {
    const files = sourceFiles(SRC_DIR);
    expect(files.length, 'no source files found').toBeGreaterThan(50);
    const problems = [];
    for (const file of files) {
      readFileSync(join(SRC_DIR, file), 'utf8').split(/\r?\n/).forEach((line, i) => {
        for (const rule of colourViolations(line, file)) problems.push(`${file}:${i + 1}: ${rule}: ${line.trim()}`);
      });
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});

describe('style guard: fill and line tokens are not text colours', () => {
  // The Fill and Line rows of the MASTER.md Colour Roles table
  const declared = [...rootTokens(readFileSync(CSS_PATH, 'utf8')).keys()];
  const roles = parseColourRoles(readFileSync(MASTER_PATH, 'utf8'), declared);
  const NOT_TEXT = [...(roles.fill || []), ...(roles.line || [])];
  const alternatives = NOT_TEXT.join('|');
  // `color` (CSS property, style key or JSX prop) set to such a token; background-color and border-color do not match
  const TEXT_ON_ROLE = { name: 'fill or line token as text colour', re: new RegExp(String.raw`(?<![-\w])color\s*[:=]\s*\{?\s*['"\u0060]?var\((?:${alternatives})\s*[,)]`) };
  // brand-dark also must not colour an icon or a line (fill, stroke): that is --color-brand-ink
  const BRAND_DARK_ICON = { name: 'brand-dark as icon or line colour (use --color-brand-ink)', re: /(?<![-\w])(?:fill|stroke)\s*[:=]\s*\{?\s*['"`]?var\(--color-brand-dark\)/ };
  // A chart legend entry `{ value, type, color }` carries the colour of its chart line, not a text colour
  const isLegendEntry = (line) => /\bvalue\s*:/.test(line) && /\btype\s*:/.test(line);
  const lineViolations = (line) => [
    ...(!isLegendEntry(line) && TEXT_ON_ROLE.re.test(line) ? [TEXT_ON_ROLE.name] : []),
    ...(BRAND_DARK_ICON.re.test(line) ? [BRAND_DARK_ICON.name] : []),
  ];

  it('the role table yields the fill and line tokens', () => {
    expect(roles.problems).toEqual([]);
    expect(NOT_TEXT).toEqual(expect.arrayContaining([
      '--color-primary', '--color-primary-hover', '--color-primary-active', '--color-success', '--color-warning', '--color-danger',
      '--color-info', '--color-brand-dark', '--color-surface-dark', '--color-border', '--color-signal', '--color-inlet',
      '--color-outlet', '--color-port-neutral', '--color-canvas-grid',
    ]));
  });

  it.each([
    ['color: var(--color-brand-dark);', 1],
    ["style={{ color: 'var(--color-brand-dark)' }}", 1],
    ['stroke="var(--color-brand-dark)"', 1],
    ['color: var(--color-primary);', 1],
    ['color: var(--color-primary-hover);', 1],
    ["style={{ color: 'var(--color-danger)' }}", 1],
    ['color: var(--color-border-active);', 1],
    ['color: var(--color-signal, #000);', 1],
    ['<Icon color="var(--color-success)" />', 1],
    ['color: var(--color-primary-text);', 0],
    ['color: var(--color-success-text);', 0],
    ['color: var(--color-text-inverse);', 0],
    ['background-color: var(--color-primary);', 0],
    ['border-color: var(--color-border);', 0],
    ['stroke: var(--color-primary);', 0],
    ['background-color: var(--color-brand-dark);', 0],
    ['color: var(--color-brand-ink);', 0],
    ["{ value: 'Clean', type: 'plainline', color: 'var(--color-success)' }", 0],
  ])('classifies %s', (line, count) => {
    expect(lineViolations(line).length).toBe(count);
  });

  it('no stylesheet rule or component sets a text colour to a fill or line token', () => {
    const problems = [];
    const scan = (file, text) => text.split(/\r?\n/).forEach((line, i) => {
      for (const rule of lineViolations(line)) problems.push(`${file}:${i + 1}: ${rule}: ${line.trim()}`);
    });
    scan('index.css', readFileSync(CSS_PATH, 'utf8'));
    for (const file of sourceFiles(SRC_DIR)) scan(file, readFileSync(join(SRC_DIR, file), 'utf8'));
    expect(problems, problems.join('\n')).toEqual([]);
  });
});
