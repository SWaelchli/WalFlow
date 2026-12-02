# Findings

Open issues to implement or review. This list is temporary: delete a finding's overview row and detail row in the
same change that commits its fix (the commit and `CHANGELOG.md` are the record). Layout and rules: `walflow-qa`
skill, "Findings list".

- IDs are for this list only. Never put them in code, test names, param ids or comments; describe the behaviour.
- Fix test-first where a test has value; the **Test** column follows the bug-fix decision tree
  (law → reference row → scenario → new test). "Gate" means lint/build is the check and no new test is added.
- Run the gate (`walflow-gate-runner`) before marking a finding fixed.

Status: `Open` (agreed, to implement) · `Review` (needs a decision or a physics check first) · `In progress` · `Fixed` (remove at commit) · `Deferred` · `Rejected`

Owner: `orch` (orchestrator: backend/simulation, API, docs) · `fe` (`walflow-frontend-dev`) · `test` (`walflow-test-author`) · `phys` (`walflow-physics-reviewer` after the change)

ID prefixes: `D-` standard deviation · `U-` UX audit · `R-` physics review · `S-` solver failure on a generated network · `F-` other

## Overview

The only place that holds the status.

| ID | Severity | Status | Finding | Proposed solution | Owner | Phase | Source |
|---|---|---|---|---|---|---|---|
| U-01 | High | Open | Undoing a canvas action (e.g. paste) silently reverts earlier inspector edits such as a regulator set point or Max Cv. | To decide: record a history snapshot after every inspector edit (nodes, edges and case overrides), so each edit is its own undo step. | fe, test | 1 | UX audit 2026-12-02 |
| U-02 | High | Open | Inspector inputs and selects have no programmatic label (axe Critical: label, select-name). | To decide: give each field label an htmlFor and the control a matching id, in the shared label helper. | fe | 1 | UX audit 2026-12-02 |
| U-03 | High | Open | Colour contrast below 4.5:1 in the Cases matrix header (active case name 2.49:1, active column 3.69:1) and the "Case variable" badge (4.48:1) (axe Serious). | To decide: darker text tokens for the active case name and the badge; lighter active header background. | fe | 1 | UX audit 2026-12-02 |
| U-14 | Medium | Open | The 3-way temperature valve defaults to Max Cv 0.1 while other valves default to 50, so a new valve throttles its line. | To decide: default Max Cv 50, as for the control valve. | fe | 1 | UX audit 2026-12-02 |
| U-10 | Medium | Open | The out-of-range temperature warning lists the same component twice, starts lower-case, and names neither the fluid nor its valid range. | To decide: de-duplicate the names; text "Temperature outside the valid range of <fluid> (<min> to <max> °C) at: …". | fe, test | 1 | UX audit 2026-12-02 |
| U-11 | Medium | Open | Pipe length validation toasts use the internal key "length_m"; 1e9 m is accepted with no warning and the table Length cell shows it truncated as "1000". | To decide: use the visible field label in messages, warn above a plausibility limit, show the full value in the table. | fe, test | 1 | UX audit 2026-12-02 |
| U-17 | Low | Review | The palette "Control Valve" is a fixed-opening throttle; the pressure-controlling valve (PCV) is "Pressure Regulator", and the palette does not say so. | To decide: palette subtitles "fixed opening (manual)" and "PCV, holds a set pressure". | fe | 1 | UX audit 2026-12-02 |
| U-18 | Medium | Fixed | A pressure instrument keeps the gauge/absolute basis it had when created: its value and alarm limits (e.g. "Alarm limits [bar(a)]") stay absolute after the global setting changes to bar(g) or psig. | Decided: follow the global basis unless the basis was set explicitly on the instrument; convert stored limits when the basis changes. | fe, test | 1 | UX audit 2026-12-02 |
| U-04 | High | Open | A pump at its discharge-pressure limit (internal relief) shows an alert only in its own Results tab; the run banner and Details list omit it. | To decide: add the pump discharge-limit alert to the run warnings, with a Show button. | fe, test | 2 | UX audit 2026-12-02 |
| U-05 | Medium | Review | The Cases matrix has no per-case fluid temperature and no control valve or regulator opening, so cases cannot be compared without switching. | To decide: add a supply temperature row and one opening row per control valve or regulator. | fe | 2 | UX audit 2026-12-02 |
| U-06 | Medium | Review | Fluid viscosity (and density) at the operating temperature is not shown anywhere, so a hand check of ΔP against viscosity cannot be done in the app. | To decide: density and dynamic viscosity rows in the pipe Results next to Reynolds. | orch, fe | 2 | UX audit 2026-12-02 |
| U-08 | Medium | Review | The Pipes table and its CSV have no From/To columns; the CSV also drops NPS/size, schedule and pipe class. | To decide: From/To (component tags) in table and CSV; size, schedule and class in the CSV. | fe, test | 2 | UX audit 2026-12-02 |
| U-09 | Medium | Open | Equipment table junction "Flow" is inconsistent: one junction shows total throughflow, another one outlet branch, differing from its canvas label. | To decide: total inflow for every junction, matching the canvas label. | fe, test | 2 | UX audit 2026-12-02 |
| U-12 | Medium | Open | The status bar keeps the time of the last single run after Solve all cases, and shows "Converged" for a case that has no results. | To decide: run status per case, updated by Solve all; "Not run yet" for a case without results. | fe, test | 2 | UX audit 2026-12-02 |
| U-13 | Medium | Review | Auto-routed pipes run through node labels, hiding values such as pump ΔP and the PSV set pressure. | To decide: canvas-coloured halo behind node label text (or route around label boxes). | fe | 2 | UX audit 2026-12-02 |
| U-15 | Low | Open | Dragging a pipe from an orifice outlet to a junction port fails silently; the reverse direction works. | To decide: accept both directions for bidirectional ports; toast the reason when a connection is refused. | fe | 2 | UX audit 2026-12-02 |
| U-16 | Low | Review | Small volumetric differences read like imbalances: a flow boundary set to 130 L/min reports 130.1 L/min, and the tank row shows a net 0.65 L/min from the density change. | To decide: show set vs delivered flow, and tank outflow/return (or mass flow) instead of a net volume. | phys, fe | 2 | UX audit 2026-12-02 |
| U-07 | Medium | Review | The centrifugal pump has no multi-point curve entry (only rated flow, rated head, rise to shut-off); a datasheet curve cannot be entered. | To decide: optional curve points fitted to the model curve, with a paste table in the inspector (model change). | orch + phys, fe | 3 | UX audit 2026-12-02 |

## Roadmap

| Phase | Entries | Why this order | Exit check |
|---|---|---|---|
| 1 | U-01, U-02, U-03, U-14, U-10, U-11, U-17, U-18 | Silent data loss and the axe gate first; the rest are small, local fixes | Undo test green; axe 0 Critical / 0 Serious on inspector + Cases; gate green |
| 2 | U-04, U-05, U-06, U-08, U-09, U-12, U-13, U-15, U-16 | Results and warnings the engineer reads to trust and compare numbers | Re-walk steps 5, 6, 8 and 9 of the systems-engineer script; gate green |
| 3 | U-07 | Model change: needs confirmed requirements and a physics review | Physics review; reference-table rows; gate green |

Commit each phase only when the user asks.

## Details

### UX audit 2026-12-02, systems engineer ([report](docs/audit/2026-12-02-systems-engineer/report.md), verdict Fail)

| ID | Details | Where | Test |
|---|---|---|---|
| U-01 | Reproduced three times: set point 2.5, paste a node, Ctrl+Z: set point 5.0; same for Max Cv 40 to 50. Undo restores the snapshot of the previous canvas action, which predates the inspector edit. | [App.jsx:1210](frontend/src/App.jsx#L1210) `updateNodeData` (no `requestSnapshot()`), [useCanvasHistory.js](frontend/src/hooks/useCanvasHistory.js) | New test: Vitest, inspector edit then canvas action then undo keeps the edit |
| U-02 | 5 number inputs and 2 selects of the centrifugal pump inspector; the canvas page alone has 0 Critical / 0 Serious. | [SetupPanel.jsx:84](frontend/src/components/panels/SetupPanel.jsx#L84) `renderLabel` | Gate (axe re-run in the re-walk) |
| U-03 | #fa8507 on #ffffff 2.49:1; #92400e on #c7ba9d 3.69:1; `.badge-case` #b45309 on #fef0e1 4.48:1 (11 px bold). | [DataList.jsx](frontend/src/components/panels/DataList.jsx) case header, [PropertyBadge.jsx](frontend/src/components/panels/PropertyBadge.jsx) | Gate |
| U-04 | Volumetric pump at its 50 bar(a) internal relief delivering 1.45 of 100 L/min; the banner "Converged, 2 warnings" lists only the regulator and the remote control valve. | [runStatus.js](frontend/src/utils/runStatus.js), pump Results alert | Scenario: Vitest on the run-warning builder with pump telemetry at the limit |
| U-05 | Rows today: system max/min pressure, sum of pump flows, total pump power, cavitation. Regulator opening seen only by switching cases: 12.8 % (10 °C), 11.3 % (20 °C), 18.3 % (50 °C). | [DataList.jsx:1123](frontend/src/components/panels/DataList.jsx#L1123) | Scenario: Vitest, rows present for a valve node |
| U-06 | Density appears only in a pump help sentence after a run. | Pipe telemetry in [ResultsPanel.jsx](frontend/src/components/details/ResultsPanel.jsx); solver telemetry if μ is not sent | Reference row if the backend sends new fields; otherwise Gate |
| U-07 | Current model: quadratic through the duty point (centrifugal_pump.md §3.1). | backend `centrifugal_pump.py` and `.md`, pump section of SetupPanel | Law / reference rows (pytest) |
| U-08 | CSV header today: Type, Name, Flow, Velocity, ΔP, P Start, P End, Temp, Length. | Pipes columns and CSV builder in [DataList.jsx](frontend/src/components/panels/DataList.jsx) | Scenario: Vitest on the CSV builder |
| U-09 | Junction 1 row 123.3 L/min (total); Junction 2 row 40.9 L/min (one branch), canvas label 122.6 L/min. | Equipment row flow for multi-port nodes in [DataList.jsx](frontend/src/components/panels/DataList.jsx) | Scenario: Vitest, junction row equals the canvas label value |
| U-10 | Seen: "temperature outside the range where the fluid properties are valid: Filter 1, Filter 1, Cooler 1 and 6 more" (tank 150 °C, ISO VG 46 valid −21 to 120 °C). | [runStatus.js:9](frontend/src/utils/runStatus.js#L9) and its name-list builder | Scenario: Vitest, names de-duplicated and range in the text |
| U-11 | Messages: "length_m must be a positive number greater than zero." and "length_m cannot be empty or zero. Reverting to previous value." | [SetupPanel.jsx:224](frontend/src/components/panels/SetupPanel.jsx#L224) | Scenario: Vitest, message uses the visible label |
| U-12 | After Solve all at 08:09 the status bar still read "Converged · 08:05:27 AM", also on a new unsolved case. | Run-status state in App.jsx | Scenario: Vitest |
| U-13 | The PSV return pipe crosses the Pump 1 "ΔP … bar" line and the PSV "Set 20.00 bar(g)". | Node label styles / edge router | Gate |
| U-14 |  | Three-way valve node defaults | Gate |
| U-15 | Failed twice from orifice port-1 to a junction port; junction to orifice worked. | React Flow connection validation in App.jsx | Scenario: Vitest on the connection check |
| U-16 | Mass balances to 0.03 %, so within physics tolerance; a presentation question. Ask `walflow-physics-reviewer` about 130.1 vs 130 L/min first. | Flow boundary and tank telemetry | Review first |
| U-17 |  | Palette definitions | Gate |
| U-18 | Reported by the user after the audit; the audit first logged it wrongly as "no units". By design today: the basis is copied from the global setting at creation and then kept per instrument. Seen in the code, not yet checked in the app: switching the instrument's basis does not convert limits already entered, so they shift by about 1 bar. | [InstrumentSetup.jsx:20](frontend/src/components/panels/InstrumentSetup.jsx#L20), [instrumentReadings.js:23](frontend/src/utils/instrumentReadings.js#L23) `defaultInstrumentData` | Scenario: Vitest, limits keep their meaning when the basis changes |
