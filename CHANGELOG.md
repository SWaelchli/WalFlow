# Changelog

All notable changes to the WälFlow project will be documented in this file.

---

## [0.2.4] - Unreleased

### Added
- **Dark mode:** a Theme setting (Light / Dark / System, default Light) in Settings > Global, remembered per user. It covers the whole app, including the canvas, equipment symbols and charts.

### Changed
- **Pressure instruments** follow the global gauge/absolute setting unless their basis is set on the instrument; alarm limits keep their meaning when the basis changes.
- **Colour roles:** the design system now says which text colour may sit on which background; every pair reaches 4.5:1 in light and dark mode, and coloured text across the app (case names, badges, hints) uses these pairs.
- **Manual Valve:** the "Control Valve" is now shown as "Manual Valve"; the palette describes it and the Pressure Regulator. Saved drawings open unchanged.
- **3-way temperature control valve:** a new one starts with Max Cv 50, like the other valves (was 0.1).
- **Temperature warning** names the fluid and its valid range, and lists each component once.
- **Inspector messages** use the field names shown on screen; a pipe longer than 10 km shows a warning.

### Fixed
- **Undo** now takes back values typed in the inspector or the data list (one step per confirmed field) and each valve-slider drag, including case overrides.
- **Canvas badges** no longer cover ports or names: the case-override marker, the warning icon and the OFF badge share one row above the name.
- **Inspector fields** are linked to their labels, so screen readers announce them and clicking a label focuses the field.
