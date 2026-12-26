# Changelog

All notable changes to the WälFlow project will be documented in this file.

---

## [0.2.4] - Unreleased

### Added
- **Dark mode:** a Theme setting (Light / Dark / System, default Light) in Settings > Global, remembered per user. It covers the whole app, including the canvas, equipment symbols and charts.
- **Shut-in sections:** pipes and equipment shut in at zero flow (behind a stopped PD pump, a seated check valve or a closed relief device) are marked "Shut in"; their assumed pressure and temperature are greyed in the data list and results, left out of the pipe heatmap, and flagged in the CSV.
- **Export all results:** File > Export results as CSV (.zip) or as Excel (.xlsx) writes all five results tables (Pipes, Equipment, Cases, Relief, Measurements) for every operating case, solving out-of-date cases first. Replaces the single-table CSV export.
- **Make a copy of a drawing:** File > Make a copy…, or the copy button on a drawing in the Drawings pane or Project Manager, makes a new drawing of your own from the saved version of any drawing you can open, into a project of your choice or none.
- **Allowed pipe classes in the Project Manager:** project owners can set them there as well as in Settings › Project; other members see them read-only.

### Changed
- **Pressure instruments** follow the global gauge/absolute setting unless their basis is set on the instrument; alarm limits keep their meaning when the basis changes.
- **Colour roles:** the design system now says which text colour may sit on which background; every pair reaches 4.5:1 in light and dark mode, and coloured text across the app (case names, badges, hints) uses these pairs.
- **Manual Valve:** the "Control Valve" is now shown as "Manual Valve"; the palette describes it and the Pressure Regulator. Saved drawings open unchanged.
- **3-way temperature control valve:** a new one starts with Max Cv 50, like the other valves (was 0.1).
- **Temperature warning** names the fluid and its valid range, and lists each component once.
- **Inspector messages** use the field names shown on screen; a pipe longer than 10 km shows a warning.
- **Run warnings** include equipment alerts (pump at its pressure or power limit, motor overload, flow boundary limits, cavitation, flashing, PSV cycling), each with Show.
- **Status bar** shows the run state of the active case; Solve all cases updates it, and a case without results says "Not run yet".
- **Pipe results** show density and dynamic and kinematic viscosity next to the Reynolds number.
- **Pipes table and CSV** have From and To columns, which the filter also searches; the CSV also has size, schedule and pipe class.
- **Tank** net flow is shown as mass flow (its own Mass Flow column in the Equipment table and CSV), so a balanced tank shows 0; a **flow boundary** shows its set flow with the temperature it applies at.
- **Flow boundary** documentation states how closely the set flow is held (0.01 % per bar of back-pressure), and that a draw on its suction limit can leave nearby static pressures below vacuum, which the run reports as a warning.
- **Draw minimum suction pressure:** a drawing flow boundary now defaults to the fluid's vapour pressure at the draw's arriving fluid temperature instead of 0 bar(a) (clearing the field in the inspector restores the default; explicit values including 0 are kept). Existing drawings that omit the field change results when a draw hits its suction limit.
- **Canvas values** have a halo, so pipes routed behind names and values no longer hide them.
- **Faster solve of networks with flow boundaries:** each flow boundary starts the solve at its set flow (Jeppson 48-pipe example: 10 instead of 1957 iterations), also when re-running after a set flow was edited (6 instead of up to ~2000); results unchanged.
- **Networks with flow boundaries on their pressure limit** solve faster: the limit is solved like a check-valve seat (Jeppson 48-pipe with all draws doubled: 0.13 s instead of 0.38 s, same flows).
- **Faster solver Jacobian assembly** (built directly in its sparse form); results bit-identical.
- **Faster property passes and residual evaluation** (network layout built once per solve, check-valve and relief path losses computed once per Jacobian row); ~4 % faster overall, results bit-identical.
- **Smaller start-up bundle:** result charts and detail views load when first shown, icons and the HTTP client sit in their own cached chunks; the build no longer warns about chunk size.
- **Validation:** pipe friction checked against published oil examples (Crane TP-410, Chopey), within 1 %; pipe entrance, reducer and fixed-K restriction verified against Crane TP-410M (1999); pump NPSHa checked against Cameron Hydraulic Data Ex. 1, 2, 3, 5, within 0.05 ft.

### Fixed
- **Reducer / expander loss** is the Crane TP-410 coefficient alone; wall friction over the fitting length is no longer added on top (Crane's K already includes it), about 10–15 % less loss for a 3" × 2".
- **Valve chart** of a fully open valve no longer shows its operating flow twice.
- **Undo** now takes back values typed in the inspector or the data list (one step per confirmed field) and each valve-slider drag, including case overrides.
- **Canvas badges** no longer cover ports or names: the case-override marker, the warning icon and the OFF badge share one row above the name.
- **Inspector fields** are linked to their labels, so screen readers announce them and clicking a label focuses the field.
- **Junction flow** is the same in the Equipment table and on the canvas (total throughflow).
- **Connections:** dragging from a port that already has a pipe starts a new pipe instead of silently grabbing the old one; every refused connection says why.
