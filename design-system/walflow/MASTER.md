# Design System Master File (WalFlow)

> **LOGIC:** When building a specific page, first check `design-system/walflow/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** WälFlow
**Platform:** desktop web app (mouse and keyboard, windows from 768 px wide). Mobile rules do not apply.
**Design Dials:** Variance 3/10 (Clean Minimalism) | Motion 3/10 (Subtle Micro-interactions) | Density 8/10 (Compact Editor Density)

This file is the **single source of truth** for how WalFlow looks: tokens, type, components and app shell sizes.
`frontend/src/index.css` implements it and must use the same names and values; when they differ, this file wins
and `index.css` is corrected. Where to place a control (menus, panes, status bar, dialogs) is in the
`walflow-ui-layout` skill. Generic advice is in the `ui-ux-pro-max` skill. Edit this file by hand; do not
regenerate it with `--persist`.

---

## Global Rules

### CSS Custom Variables & Tokens

```css
:root {
  /* Primary Accent (Action) */
  --color-primary: #FA8507;
  --color-primary-hover: #E07600;
  --color-primary-active: #C86900;
  --color-primary-text: #AD4F08; /* orange as text: 5.4:1 on white, 4.8:1 on the orange tint (#FA8507 is 2.49:1) */
  --color-primary-tint: rgba(250, 133, 7, 0.12);
  --color-primary-glow: rgba(250, 133, 7, 0.35);

  /* Brand Dark (Active States) */
  --color-brand-dark: #395253;
  --color-brand-darker: #263839;
  --color-brand-darkest: #1A2829;
  --color-brand-light: #4A6768;
  --color-brand-ink: #395253; /* brand teal as text, icon, pipe and symbol line on surfaces (brand-dark is a fill) */

  /* Surfaces & Backgrounds */
  --color-bg-canvas: #F0F4F4;
  --color-surface: #FFFFFF;
  --color-surface-hover: #F8FAFA;
  --color-surface-muted: #F4F7F6; /* secondary button hover, panel and rail backgrounds */
  --color-surface-dark: #223233;

  /* Borders & Dividers */
  --color-border: #D8E2E1;
  --color-border-hover: #B8C9C8;
  --color-border-active: #FA8507;

  /* Text & Labels */
  --color-text-primary: #1C2B2C;
  --color-text-secondary: #405758; /* 7.7:1 on white, a clear step above muted (as in the dark theme) */
  --color-text-muted: #5C7374; /* 5.0:1 on white, 4.5:1 on the canvas and panel backgrounds */
  --color-text-inverse: #FFFFFF;

  /* Semantic Alerts */
  --color-success: #10B981;
  --color-success-text: #166534; /* green as text and icon on its tint */
  --color-success-tint: #F0FDF4;
  --color-success-border: #BBF7D0;
  --color-warning: #F59E0B;
  --color-warning-text: #AD4F08; /* amber as text: 5.4:1 on white, 4.8:1 on the tints */
  --color-warning-text-strong: #92400E;
  --color-warning-bg: #FFFBEB;
  --color-warning-border: #FDE68A;
  --color-danger: #EF4444;
  --color-danger-text: #B91C1C; /* red as small text: 6.5:1 on white (#EF4444 is 3.76:1) */
  --color-danger-tint: #FEF2F2;
  --color-danger-border: #FEE2E2;
  --color-info: #0284C7;
  --color-info-text: #0369A1;    /* blue as text on its tint */
  --color-info-tint: #F0F9FF;
  --color-info-border: #BAE6FD;

  /* Diagram semantics (canvas) */
  --color-signal: #587071;       /* signal (sensing) lines */
  --color-inlet: #0284C7;
  --color-outlet: #E11D48;
  --color-port-neutral: #587071; /* junction, orifice, filter ports: 5.3:1 on white */
  --color-canvas-grid: #B8C9C8;  /* canvas background dots */
  --color-backdrop: rgba(26, 40, 41, 0.45); /* scrim behind modals and dialogs */

  /* Spacing Scale (Compact Density) */
  --space-xs: 2px;
  --space-sm: 4px;
  --space-md: 8px;
  --space-lg: 12px;
  --space-xl: 16px;
  --space-2xl: 24px;
  --space-3xl: 32px;

  /* Radius Tokens */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-full: 9999px;

  /* Shadow Depths */
  --shadow-sm: 0 1px 2px 0 rgba(57, 82, 83, 0.05);
  --shadow-md: 0 4px 12px -2px rgba(57, 82, 83, 0.1), 0 2px 4px -2px rgba(57, 82, 83, 0.06);
  --shadow-lg: 0 10px 25px -3px rgba(57, 82, 83, 0.14), 0 4px 6px -2px rgba(57, 82, 83, 0.05);
  --shadow-xl: 0 20px 35px -5px rgba(57, 82, 83, 0.2);

  /* Type Scale (nothing below 11px in UI chrome) */
  --fs-xs: 11px;   /* captions, badges, table meta */
  --fs-sm: 12px;   /* labels, buttons, inputs, secondary text, dense tables */
  --fs-base: 13px; /* body text */
  --fs-md: 14px;   /* emphasised body, modal subtitles */
  --fs-lg: 16px;   /* section, panel and modal titles */
  --fs-xl: 20px;   /* headings in full-page modals and pages */
  --fs-2xl: 24px;  /* page titles, empty-state glyphs */

  /* Canvas text (zooms with the drawing; see "Canvas values") */
  --fs-canvas-meta: 9px;    /* node name, secondary lines, status badges */
  --fs-canvas-value: 10px;  /* values on nodes and the pipe hover label */

  /* Typography Pairing */
  --font-sans: 'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  --font-mono: 'JetBrains Mono', 'Fira Code', 'Roboto Mono', monospace;

  /* App Shell Sizes (see "App Shell & Layout") */
  --shell-menubar-h: 40px;
  --shell-commandbar-h: 44px;
  --shell-statusbar-h: 28px;
  --shell-rail-w: 48px;
  --shell-pane-w: 288px;       /* default; resizable 240-400 */
  --shell-inspector-w: 320px;  /* default; resizable 280-480 */
  --shell-results-h: 280px;    /* default; resizable 160 to 70% of the workspace */
  --shell-results-collapsed-h: 36px;
  --shell-canvas-min-w: 480px;
  --shell-canvas-min-h: 320px;
  --shell-flyout-w: 576px;     /* status bar flyouts */
  --shell-overlay-w: 336px;    /* canvas overlay cards (top right) */
  --control-h: 30px;           /* buttons, inputs, selects */
  --control-h-sm: 24px;        /* table cells, chips, status bar items */
  --icon-sm: 16px;             /* menus, dense rows, status bar */
  --icon-md: 20px;             /* command bar, rail */

  /* Layers: use these, never raw z-index numbers */
  --z-canvas-overlay: 10;      /* legend, relief scenario manager, run banners, canvas controls */
  --z-pane-overlay: 100;       /* side pane or inspector shown over the canvas */
  --z-popover: 1000;           /* menus, dropdowns, context menus, status flyouts, tooltips */
  --z-modal: 2000;
  --z-dialog: 2500;            /* confirm and name dialogs, which can open over a modal */
  --z-toast: 3000;
}
```

### Dark Theme

The Theme setting (Settings pane > Global: Light, Dark or System, default Light) sets `data-theme="dark"` or
`"light"` on `<html>`; System follows the operating system and switches live. Only colour tokens change, so every
component that uses tokens is themed for free; a hex or rgb colour in a component breaks dark mode and is not
allowed. Kept from the light theme: `--color-primary` (orange), the `--color-brand-dark*` fills with
`--color-text-inverse` on them, and `--color-border-active`. Use `--color-brand-ink`, never `--color-brand-dark`,
for teal text, icons, pipes and symbol lines. The canvas follows the theme (React Flow `colorMode`, canvas dots
from `--color-canvas-grid`). Text tokens keep at least 4.5:1 on every background token in both themes (see "Colour Roles" below). The menu bar
logo has a dark variant (`assets/Logo_WalFlow_Dark.svg`): the same artwork with the teal set to the dark
`--color-brand-ink` (#9CC3C4) and the orange unchanged; any other place that shows the logo uses it in dark mode too.

```css
:root[data-theme="dark"] {
  color-scheme: dark;

  --color-primary-hover: #FB9A33;
  --color-primary-active: #E07600;
  --color-primary-text: #FDA448; /* orange as text: 8.3:1 on surface */
  --color-primary-tint: rgba(250, 133, 7, 0.16);
  --color-primary-glow: rgba(250, 133, 7, 0.40);
  --color-signal: #8FA6A7;

  --color-brand-ink: #9CC3C4; /* 8.9:1 on surface */

  --color-bg-canvas: #0F1A1B;
  --color-surface: #172324;
  --color-surface-hover: #1E2C2D;
  --color-surface-muted: #1B2829;
  --color-surface-dark: #0B1415;

  --color-border: #2C3D3E;
  --color-border-hover: #3E5455;

  --color-text-primary: #E3ECEC;  /* 13.6:1 on surface */
  --color-text-secondary: #A3B7B8; /* 8.0:1 on surface */
  --color-text-muted: #8CA3A5;     /* 6.1:1 on surface, 4.7:1 on the status tints */

  --color-success: #34D399;
  --color-success-text: #6EE7B7;
  --color-success-tint: rgba(16, 185, 129, 0.14);
  --color-success-border: rgba(16, 185, 129, 0.35);
  --color-warning: #FBBF24;
  --color-warning-text: #FCD34D;
  --color-warning-text-strong: #FDE68A;
  --color-warning-bg: rgba(245, 158, 11, 0.14);
  --color-warning-border: rgba(245, 158, 11, 0.38);
  --color-danger: #F87171;
  --color-danger-text: #FCA5A5;
  --color-danger-tint: rgba(239, 68, 68, 0.14);
  --color-danger-border: rgba(239, 68, 68, 0.35);
  --color-info: #38BDF8;
  --color-info-text: #7DD3FC;
  --color-info-tint: rgba(2, 132, 199, 0.16);
  --color-info-border: rgba(56, 189, 248, 0.35);
  --color-inlet: #38BDF8;
  --color-outlet: #FB7185;
  --color-port-neutral: #8FA6A7;
  --color-canvas-grid: #33484A;
  --color-backdrop: rgba(0, 0, 0, 0.6);

  --shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.3);
  --shadow-md: 0 4px 12px -2px rgba(0, 0, 0, 0.45), 0 2px 4px -2px rgba(0, 0, 0, 0.3);
  --shadow-lg: 0 10px 25px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -2px rgba(0, 0, 0, 0.3);
  --shadow-xl: 0 20px 35px -5px rgba(0, 0, 0, 0.6);
}
```

### Colour Roles: Text on Background

Every colour token has one role. Pick the text colour from the **text** column and the background from the
**background** column; any text token may sit on any background token in the table. This holds in both themes,
because each pair is checked there.

| Role | Tokens | Use for |
|---|---|---|
| **Text** | `--color-text-primary`, `-secondary`, `-muted`, `--color-primary-text`, `--color-brand-ink`, `--color-success-text`, `--color-warning-text`, `--color-warning-text-strong`, `--color-danger-text`, `--color-info-text` | Text, numbers, small icons and glyphs that carry meaning |
| **Background** | `--color-surface`, `-surface-hover`, `-surface-muted`, `--color-bg-canvas`, `--color-primary-tint`, `--color-success-tint`, `--color-warning-bg`, `--color-danger-tint`, `--color-info-tint` | Panels, rows, cells, badges, chips, banners, highlighted (active, selected) rows |
| **Fill** | `--color-primary` (and `-hover`, `-active`), `--color-success`, `--color-warning`, `--color-danger`, `--color-info`, `--color-brand-dark*`, `--color-surface-dark` | Solid shapes: buttons, dots, bars, chart lines, progress, focus rings; text on a fill is `--color-text-inverse` |
| **Line** | `--color-border*`, `--color-signal`, `--color-inlet`, `--color-outlet`, `--color-port-neutral`, `--color-canvas-grid` | Borders, dividers, pipes, ports, signal lines |

Rules:

1. **A fill or line token is never a text colour.** Orange text is `--color-primary-text`, amber text is
   `--color-warning-text`, and so on. `--color-primary` as text is 2.5:1 on white and fails.
2. **Text never sits on a fill**, except `--color-text-inverse` on `--color-primary` and `--color-brand-dark*`
   (buttons, menu bar).
3. **Contrast:** every text token reaches **4.5:1** on every background token, in both themes (tints measured over
   `--color-surface`). Large text (≥ 18 px, or ≥ 14 px bold) and meaningful glyphs need 3:1; chart lines and
   legend swatches are fills and need 3:1 against the chart background.
4. **No opacity on text.** Fading text with `opacity` drops its contrast below the pair it was checked for; use
   `--color-text-muted` instead. A disabled control may use opacity, because WCAG exempts disabled controls.
5. **Emphasis is weight or a tint, not a fill colour.** An active case or selected row uses a background token
   (`--color-primary-tint`) with normal text, or `--color-primary-text` with weight 600.
6. **A new colour is a new token** with a value for each theme and a row in this table; components never hold a
   hex, rgb or hsl value.

---

## Typography

*   **Font Family:** Inter, bundled through `@fontsource-variable/inter` (works offline).
*   **Type scale (tokens in `frontend/src/index.css`):** `--fs-xs` 11px, `--fs-sm` 12px, `--fs-base` 13px, `--fs-md` 14px, `--fs-lg` 16px, `--fs-xl` 20px, `--fs-2xl` 24px. Use the tokens, not raw px; nothing below 11px in UI chrome. Text on the canvas zooms with the drawing and uses the canvas tokens `--fs-canvas-meta` and `--fs-canvas-value` (see "Canvas values").
*   **Casing:** sentence case for labels, buttons, chips and badges; UPPERCASE only for small section headers.
*   **Icons:** Phosphor (regular weight) through `components/symbols/IconLibrary.jsx` only; no emoji as icons. When Phosphor has no fitting icon, a hand-drawn SVG goes in `IconLibrary.jsx` on the same grid and stroke (for example `ReliefValveIcon`).
*   **Weights:** Light (300), Regular (400), Medium (500), SemiBold (600), Bold (700), Black (900).
*   **Header Selection:** Strict bold/heavy weight selectors to emphasize visual landmarks.

---

## Component CSS Specifications

### 1. Buttons

```css
/* Base Transition Utilities */
.btn-primary,
.btn-secondary,
.btn-danger-ghost {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  font-family: var(--font-sans);
  font-size: var(--fs-sm);
  font-weight: 600;
  border-radius: var(--radius-sm);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  box-sizing: border-box;
  transition: all 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  outline: none;
}

/* Primary Button (Action CTAs) */
.btn-primary {
  background-color: var(--color-primary);
  color: var(--color-text-inverse);
  border: 1px solid transparent;
}
.btn-primary:hover {
  background-color: var(--color-primary-hover);
}
.btn-primary:active {
  background-color: var(--color-primary-active);
}
.btn-primary:focus-visible {
  box-shadow: 0 0 0 3px var(--color-primary-glow);
}
.btn-primary:disabled {
  background-color: var(--color-border);
  color: var(--color-text-secondary);
  cursor: not-allowed;
}

/* Secondary Button (Neutral Actions) */
.btn-secondary {
  background-color: var(--color-surface);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border);
}
.btn-secondary:hover {
  background-color: var(--color-surface-muted);
  border-color: var(--color-border-hover);
}
.btn-secondary:active {
  background-color: var(--color-border);
}
.btn-secondary:focus-visible {
  border-color: var(--color-primary);
}

/* Danger Button (Destructive Triggers) */
.btn-danger-ghost {
  background-color: transparent;
  color: var(--color-danger);
  border: 1px solid transparent;
}
.btn-danger-ghost:hover {
  background-color: var(--color-danger-tint);
  border-color: var(--color-danger-border);
}
.btn-danger-ghost:active {
  background-color: var(--color-danger-border);
}
```

### 2. Form Fields

```css
.form-input,
.form-select {
  height: 30px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
  background-color: var(--color-surface);
  color: var(--color-text-primary);
  font-size: var(--fs-sm);
  font-family: inherit;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.form-input:hover,
.form-select:hover {
  border-color: var(--color-border-hover);
}

.form-input:focus,
.form-select:focus {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px var(--color-primary-glow);
}
```

### 3. Sidebar Drag Cards & Lists

```css
/* Category Header Collapses */
.sidebar-category-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-md) var(--space-sm);
  cursor: pointer;
  outline: none;
  user-select: none;
}

/* Drag Cards */
.sidebar-drag-card {
  padding: 12px 8px;
  background-color: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: grab;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 120px;
  text-align: center;
  box-shadow: var(--shadow-sm);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}
.sidebar-drag-card:hover {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}
.sidebar-drag-card:active {
  cursor: grabbing;
}

/* Standard List Items */
.sidebar-list-item {
  width: 100%;
  padding: 8px 10px;
  background-color: transparent;
  border: none;
  border-radius: var(--radius-sm);
  font-size: var(--fs-sm);
  text-align: left;
  cursor: pointer;
  color: var(--color-text-primary);
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  display: flex;
  align-items: center;
  gap: 6px;
}
.sidebar-list-item:hover {
  background-color: var(--color-primary-tint);
  color: var(--color-primary);
}
```

### 4. Modals & Dialogs

```css
/* Modal Overlay / Backdrop Scrim */
.modal-overlay {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background-color: rgba(28, 43, 44, 0.5);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  z-index: var(--z-modal);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  box-sizing: border-box;
}

/* Modal Content Container */
.modal-container {
  background-color: var(--color-surface);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-xl);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: walflowFadeIn 0.2s ease-out;
  box-sizing: border-box;
}

/* Modal Header Area */
.modal-header {
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border);
  background-color: var(--color-surface-hover);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

/* Modal Title */
.modal-title {
  margin: 0;
  font-size: var(--fs-lg);
  font-weight: 700;
  color: var(--color-text-primary);
}

/* Modal Body area */
.modal-body {
  padding: 20px;
  overflow-y: auto;
}

/* Modal Footer / Actions Row */
.modal-footer {
  padding: 12px 20px;
  border-top: 1px solid var(--color-border);
  background-color: var(--color-surface-hover);
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

/* Keyboard Shortcut KBD element style */
.modal-kbd {
  background-color: var(--color-surface-hover);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border);
  box-shadow: 0 1px 0 var(--color-border-hover);
  border-radius: var(--radius-sm);
  padding: 2px 6px;
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
}
```

### 5. App Shell Bars

```css
/* Menu bar (row 1) and command bar (row 2) */
.shell-menubar   { height: var(--shell-menubar-h);    background: var(--color-surface); border-bottom: 1px solid var(--color-border); }
.shell-commandbar{ height: var(--shell-commandbar-h); background: var(--color-surface); border-bottom: 1px solid var(--color-border); gap: var(--space-md); padding: 0 var(--space-lg); }

/* Menu bar entries: text buttons, no border; open menu uses the active state */
.menubar-item         { height: 28px; padding: 0 var(--space-md); font-size: var(--fs-base); border-radius: var(--radius-sm); background: transparent; }
.menubar-item:hover,
.menubar-item[aria-expanded="true"] { background: var(--color-surface-muted); }

/* Dropdown menus and context menus share one look */
.menu      { min-width: 220px; padding: var(--space-sm); background: var(--color-surface); border: 1px solid var(--color-border); border-radius: var(--radius-md); box-shadow: var(--shadow-lg); z-index: var(--z-popover); }
.menu-item { height: 28px; padding: 0 var(--space-md); font-size: var(--fs-base); display: grid; grid-template-columns: var(--icon-sm) 1fr auto; gap: var(--space-md); align-items: center; }
.menu-item kbd { font-family: var(--font-mono); font-size: var(--fs-xs); color: var(--color-text-secondary); }
.menu-item[aria-disabled="true"] kbd { color: inherit; }

/* Activity rail: icon buttons with a visible active marker */
.shell-rail            { width: var(--shell-rail-w); background: var(--color-surface-muted); border-right: 1px solid var(--color-border); }
.rail-button           { width: 40px; height: 40px; border-radius: var(--radius-sm); color: var(--color-text-secondary); }
.rail-button[aria-pressed="true"] { color: var(--color-brand-ink); box-shadow: inset 2px 0 0 var(--color-primary); background: var(--color-surface); }

/* Status bar: quiet, one line, small text; items are buttons when they open a flyout */
.shell-statusbar { height: var(--shell-statusbar-h); background: var(--color-surface-muted); border-top: 1px solid var(--color-border); font-size: var(--fs-xs); color: var(--color-text-secondary); gap: var(--space-xl); padding: 0 var(--space-lg); }
.status-item     { height: var(--control-h-sm); display: inline-flex; align-items: center; gap: var(--space-sm); }
```

### 6. Canvas values

Every text a node shows under its symbol goes through two shared components; nodes pass data and never style text
themselves.

* **Node readout** (`frontend/src/nodes/NodeReadout.jsx`, passed as `BaseNode`'s `footer`): an optional name line,
  then rows of `{ label?, value, unit? }`, then optional secondary lines and optional status badges.
* **Status badge** (`frontend/src/components/common/StatusBadge.jsx`): the only coloured mark on a node. Kinds
  `neutral`, `success`, `warning`, `danger`, `info`; always words (OFF, OPEN, BURST, HH), never colour alone. The
  same component is used in the inspector results views.

```css
.node-readout        { font-family: var(--font-sans); text-align: center; line-height: 1.1; paint-order: stroke fill; -webkit-text-stroke: 3px var(--color-bg-canvas); text-shadow: 0 0 2px var(--color-bg-canvas); }
.node-readout-name   { font-size: var(--fs-canvas-meta); font-weight: 700; color: var(--color-text-primary); }
.node-readout-value  { font-size: var(--fs-canvas-value); font-weight: 600; color: var(--color-brand-ink); font-variant-numeric: tabular-nums; }
.node-readout-unit   { font-weight: 500; }
.node-readout-meta   { font-size: var(--fs-canvas-meta); font-weight: 500; color: var(--color-text-secondary); }

.status-badge          { display: inline-flex; align-items: center; gap: var(--space-xs); padding: 0 var(--space-sm); border: 1px solid; border-radius: var(--radius-full); font-size: var(--fs-canvas-meta); font-weight: 700; line-height: 1.5; white-space: nowrap; flex-shrink: 0; }
.status-badge-neutral  { color: var(--color-text-secondary);      background: var(--color-surface-muted); border-color: var(--color-border); }
.status-badge-success  { color: var(--color-success-text);        background: var(--color-success-tint);  border-color: var(--color-success-border); }
.status-badge-warning  { color: var(--color-warning-text-strong); background: var(--color-warning-bg);    border-color: var(--color-warning-border); }
.status-badge-danger   { color: var(--color-danger-text);         background: var(--color-danger-tint);   border-color: var(--color-danger-border); }
.status-badge-info     { color: var(--color-info-text);           background: var(--color-info-tint);     border-color: var(--color-info-border); }
```

Rules:

* **A readout label has no colon**: "ΔT -21.5 K", "ΔP 4.93 bar", "Set 19.00 bar(g)". The guard test fails on a label
  ending in a colon.
* **Pressure units**: absolute "bar(a)", gauge "bar(g)", difference "bar"; imperial "psia", "psig", "psi". Any other
  pressure unit follows the metric pattern ("kPa(a)", "kPa(g)").
* **A unit beside a label goes in square brackets**, for every unit: "Set Pressure [bar(g)]", "Flow [m³/h]",
  "Temperature [°C]". A unit after a value has no brackets: "19.00 bar(g)".
* **A number never carries colour**, whatever its sign, size or state: heater duty, a setpoint, an outlet
  temperature, an alarm limit are all values in `.node-readout-value`. A sign stays a sign (heating positive).
* **Relief devices show the set or burst pressure and their state only.** Relief flow belongs in the inspector and
  the Relief tab, which keeps the readout short.
* Colour on a node is allowed only on a state: the status badge, or the `BaseNode` warning icon
  (`--color-danger-text`). Pipe heatmap colours are the one exception, because a legend explains them.
* Port identities are not values and may keep a colour, from tokens only: the diagram tokens (`--color-inlet`,
  `--color-outlet`, `--color-port-neutral`) for ports, `--color-danger-text` for a three-way valve's hot port letter.
* Symbol strokes use tokens too (for example the rupture disc symbol).
* **Node text has a canvas-coloured halo** (`.node-readout`: stroke painted under the fill, in `--color-bg-canvas`),
  so a pipe routed behind a name or value never hides it. Badges keep their own background and no halo.
* **Mass balances read as mass.** A tank's net flow is a mass flow (kg/s, lb/s) using the solver's pipe-end
  densities, so a balanced tank shows 0; a flow boundary shows its set value with the temperature it applies at
  ("Set 130 L/min at 20 °C") next to the actual flow.
* **Badges never cover the symbol, a port, a pipe, the name or a readout.** Node badges live in the first row of
  the label stack, above the name, side by side: the case-override marker (`.node-case-badge`), the warning icon
  (`.node-warning-icon`) and the OFF badge. Nothing is absolutely positioned on or around the symbol, because ports and routed pipes can reach any
  side of it.
* **Shut in:** a node whose ports are all flagged `stagnant` by the solver (a section shut in at zero flow, where
  pressure and temperature are assumed) shows a neutral "Shut in" badge in the same row; its numbers keep the value
  style. A node shut in on one side only gets no badge. A shut-in pipe is left out of the heatmap and drawn in the
  neutral pipe colour. The rule lives in one helper, `utils/stagnant.js`.
* Helper classes in `index.css` for the rest of the node text: `.node-readout-row/-label/-badges`,
  `.symbol-text-meta/-value` (SVG letters in symbols), `.port-letter-hot/-cold`, `.instrument-*`, `.note-*`
  (text bubble sizes from `--fs-*`), `.node-warning-icon`, `.node-off-badge`, `.node-case-badge`.
* No hex literals, numeric `fontSize` or inline colour styles in `frontend/src/nodes/`; a static guard test
  (`src/test/styleGuard.test.js`) enforces it.

### 7. Results display

Every view in the inspector Results tab is a list of `ResultSection`s built from the shared blocks in
`frontend/src/components/details/`. Views pass data and do not style text themselves.

| Block | Use | Style |
|---|---|---|
| `ResultSection` | Every group of results: a title plus content | The one section header: `--fs-xs`, weight 700, uppercase, 3px `--color-primary` left border |
| `ResultTable` / `ResultRow` | Every key/value result; optional extra columns (ports, cases) | Label left, secondary colour, weight 500, no colon; value right-aligned, `--font-mono`, tabular, weight 600, primary text; unit after the value, `--fs-xs`, secondary; `—` for no value |
| `StatusBadge` | Any state (open/closed, intact/burst, OFF, alarm) | The canvas component (`components/common/StatusBadge.jsx`) |
| `ResultCallout` | Warnings, errors and notices (cavitation, overload, no results) | Info-bar style; tone `warning`, `danger` or `info`; icon plus words |
| `ResultChart` | Every chart frame, 240px high, or 150px with `compact` | Chart font sizes and colours from tokens; shared axis and grid props in `chartProps.js` |
| `ResultMeter` | A share or utilisation bar | State colour on the bar, never on the number |
| `SegmentedToggle` | Switching one section between views, such as the valve chart's `ΔP – Flow` / `Flow – Cv` or the pump chart's `Pressure` / `Head` | `.segmented`; buttons with `aria-pressed`, tokens only; sits in the `ResultSection` header through its `actions` slot, next to the badge. View state is local, not saved |

Rules:

* Equipment-specific content (pump curves, PSV pressure scale, mixing balance) goes inside a section as its own
  child. It may have its own layout, but any label/value, badge or warning in it uses the blocks.
* **All numbers go through the `UnitContext` formatters or the shared dimensionless formatter**; no `toFixed` in a view.
  `formatDimensionless(value, quantity)` uses fixed decimals: `percent` 1, `percentWhole` 0, `ratio` 3, `reynolds` 0,
  `cv` 2, `temperatureDiff` 1.
* A number never carries colour here either; colour belongs to a badge or callout.
* **Assumed values are muted:** pressure and temperature of a port in a shut-in section (`stagnant`) use
  `--color-text-muted`, never opacity, here and in the results panel tables, with a neutral "Shut in" badge or note
  explaining "No flow: pressure and temperature are assumed, not calculated." Only the flagged side is muted; a fully
  shut-in pipe or node also gets the badge. This is the one muted number, and only off the canvas. `ResultRow`'s
  `assumed` prop (or `{ value, assumed }` per column) gives `.result-value-assumed`; `ResultShutIn` is the badge block
  (`.result-shutin`); the data list puts its badge in `.datalist-name-cell`.
* A section's overall verdict or state (OFF, WITHIN LIMIT, EXCEEDS 10 % LIMIT) is its `ResultSection` badge, not a
  table cell. Canvas and Results take a shared state from one helper in `utils/nodeReadouts.js`, so they cannot disagree.
* A meter sits directly under the row it illustrates, and its heading or caption says what it shows. A valve opening has
  its own section, apart from any flow split.
* Mono is for numbers. A text value (valve type, action, port direction) uses `ResultRow`'s `text` prop
  (`.result-value-text`, sans). A value never breaks inside a number, and a unit stays on one line, so nothing but the
  unit goes in the `unit` prop: a second value, such as gauge pressure, gets its own row (`LinePressureRows`).
* A long name in a label column may break, so the value columns fit the pane.
* `—` means no value. A port without a pipe reads "Not connected" after a run.
* Tables with one column per port or case put the unit once beside the label (`labelUnit`), so the cells hold only
  numbers; `.result-table-wrap` scrolls a table that still does not fit, without widening the pane.
* A chart legend sits above the plot in normal flow (`ResultChart`'s `legend` prop), never inside the plot, and
  curves are clipped to the plot area. The y-range contains every curve the legend lists. With nothing to draw, such as
  an OFF pump, the chart shows `ResultChart`'s `empty` text instead of an empty plot and legend.
* Shaded ranges in a plot (such as the valve's control range by opening) use the tint tokens and appear in the legend
  as a `swatch` entry (`ChartLegend`); a marker in a range takes that range's state colour.
* Equipment without a dedicated view gets the generic view, which is itself built from these blocks.
* The results panel tables (`DataList.jsx`) use the same value cell style (`.result-value`); their table layout stays.
* Classes live in `index.css` under the `.result-` prefix (`result-section`, `result-table`, `result-label`,
  `result-value`, `result-unit`, `result-callout`, `result-chart`, `result-meter`, `result-scale`).
* No hex literals, numeric `fontSize`, or `toFixed(` in `frontend/src/components/details/`; the style guard test
  (`src/test/styleGuard.test.js`) enforces it.

---

## App Shell & Layout

What goes into each region, and the rules for adding to it, are in the `walflow-ui-layout` skill. This section
fixes the geometry.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Menu bar 40  Logo  File Edit View Simulation Tools Help  Drawing·saved  User │
├──────────────────────────────────────────────────────────────────────────────┤
│ Command bar 44  Undo  Redo  |  Run Simulation  |  Case ▾      panel toggles  │
├────┬────────────┬───────────────────────────────────────────┬────────────────┤
│Rail│ Side pane  │ Canvas (min 480×320)                      │ Inspector      │
│ 48 │ 288        │                                           │ 320, full      │
│    │            ├───────────────────────────────────────────┤ height         │
│    │            │ Results panel 280 (collapsed 36)          │                │
├────┴────────────┴───────────────────────────────────────────┴────────────────┤
│ Status bar 28  run result · case · solve time · warnings  units · zoom       │
└──────────────────────────────────────────────────────────────────────────────┘
```

* **Grid:** the shell is one CSS grid filling the window (`height: 100%`, no page scroll). Only pane, inspector,
  results and dialog bodies scroll.
* **Spacing:** multiples of 4 px, from the `--space-*` tokens. Panel padding `--space-lg`; gaps between groups
  `--space-md`; between sections `--space-2xl`.
* **Splitters:** between side pane and canvas, canvas and inspector, canvas and results panel. 4 px hit area
  (8 px with padding), keyboard arrows step 24 px (Shift: 80 px), sizes remembered per browser.
* **Canvas minimum:** `--shell-canvas-min-w` × `--shell-canvas-min-h`. A pane that would push the canvas below it
  opens as an overlay over the canvas instead of docking.

### Breakpoints (window width)

| Name | Width | Shell behaviour |
|---|---|---|
| Wide | ≥ 1440 px | Side pane, inspector and results panel all docked. |
| Large | 1008-1439 px | Docked while the canvas minimum holds; otherwise the side pane overlays when the inspector opens (below 1136 px = rail + pane + inspector + canvas minimum). |
| Medium | 768-1007 px | Side pane and inspector open as overlays (`--z-pane-overlay`, shadow-lg, close on Esc or outside click). Results panel starts collapsed. Command bar shows icons with tooltips; Run keeps its label. Drawing name truncates. |
| Small | < 768 px | Best effort only: same as medium, no layout guarantees. |

Breakpoints are the Windows app breakpoints (641 / 1008 px) adapted to WalFlow's 768 px floor, plus a wide state.

Status bar slots hide one by one as the window narrows: zoom below 1008 px, selection below 900 px, units below
820 px. Below 1008 px the menu bar also hides the app version and the project path, and the lock chip shows a lock
icon plus the holder's name, "Editing" or "Other tab".

### Page mode

A page (`AppShell mode="page"`, `.app-shell[data-mode="page"]`) uses the same grid, bars and tokens, without the rail,
inspector and results panel:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Menu bar 40  Logo  The page's menus              Page name              User │
├──────────────────────────────────────────────────────────────────────────────┤
│ Page tab strip 44  ← Back to drawing  Tab  Tab  Tab                          │
├────────────┬─────────────────────────────────────────────────────────────────┤
│ List 288   │ Details (scrolls)                                               │
├────────────┴─────────────────────────────────────────────────────────────────┤
│ Status bar 28  entries · source · Read-only / Can edit                       │
└──────────────────────────────────────────────────────────────────────────────┘
```

The list uses the side pane's styles and width, and overlays below 1008 px. Classes: `.page-tabbar`, `.page-tabs`,
`.page-list`, `.page-list-actions`, `.page-list-filter`, `.page-list-items`, `.page-empty`, `.page-details`,
`.page-toolbar`, `.page-edit-bar` (sticks to the top of the details while editing, at `--z-canvas-overlay`),
`.shell-page-main`. Edit forms use `.form-grid` with `.form-label` above each input. What goes where is in the
`walflow-ui-layout` skill.

### Layers

Use the `--z-*` tokens only. Canvas overlays never sit above menus; menus never above dialogs; toasts sit above
everything and never block input.

---

## Style Guidelines

*   **Exaggerated Minimalism:** Leverage plenty of empty canvas workspace offset by tight, functional editor sidebars. High contrast borders and flat colors are preferred over heavy shadows and background gradients.
*   **SVG-Only Rule:** All structural icons must be vector-based. Use Phosphor icons, or hand-drawn SVG on the same grid, through `IconLibrary.jsx`. Do not use emojis inside structural buttons or navigation blocks.
*   **Focus Ring Accessibility:** Keyboard outlines must always be visible. Always define `:focus-visible` styling using `outline` offsets or shadow glow rings.
*   **Consistent Motion Ease:** CSS transition durations must stay in the 150-200ms range using native `cubic-bezier(0.4, 0, 0.2, 1)` easing.

---

## Pre-Delivery Checklist

Before delivering code changes, ensure compliance:
- [ ] No structural emojis are in use (vector SVG elements only).
- [ ] Proper `cursor-pointer` or cursor grab semantics exist for interactive triggers.
- [ ] Focused elements have visual ring indicators (keyboard navigation compliance).
- [ ] Contrast ratios meet WCAG AA standards.
- [ ] Transitions remain fluid (150-200ms) with no layout jitter or shifting.
- [ ] Colours, sizes, spacing and z-index come from the tokens above; no new hex or raw z-index values.
- [ ] Icon-only buttons have an accessible name and a tooltip with the shortcut.
- [ ] The shell holds at 1920, 1440, 1280, 1024 and 768 px wide: nothing clipped, canvas minimum kept.
