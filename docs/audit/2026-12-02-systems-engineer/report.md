# UX audit: Lube & Seal Oil Systems Engineer (2026-12-02)

**Persona Lock**: Lube & seal oil systems engineer, eight years on rotating-equipment auxiliaries, new to WalFlow, checks every number by hand
**Source**: [docs/personas/systems-engineer.md](../../personas/systems-engineer.md)
**Locked at**: 2026-12-02 07:56 (local)
**Account**: `test_alice` (member), project "WalFlow Test Team", drawing "Audit skid 2026-12-02"
**App**: v0.2.4 Dev, `http://localhost:5173`, Chrome (Claude in Chrome), light theme
**Viewport**: 1718x847 CSS px (1920x1080 window at 125 % scaling), 1280x720 for step 9, 1904x895 after the window was restored

Out of scope, as the user asked: the "Opening drawing…" overlay that stays up after restoring a browser draft. It happens only in this test environment.

```
═══════════════════════════════════════════════════════════
VERDICT: Fail

Persona: systems-engineer
Surfaces audited: 1 / 1 route (canvas workspace: canvas, inspector, results panel
  Pipes/Equipment/Cases tabs, Settings pane, File/Edit/Simulation menus, warning details)
Interaction Manifest: complete (all required entries present, see below)

Hard Gates: console errors 0, warnings 5 (5 allowlisted, 0 reportable), network 5xx 0,
  403/404 auth 0, layout-collapse 0, axe Critical 2 rules / 7 nodes, axe Serious 1 rule / 4 nodes
Performance (on the canvas with the 28-node audit drawing): LCP 0.65 s / CLS 0.044 / INP 224 ms
  (thresholds 4.0 s / 0.25 / 500 ms): green

Findings:
  Critical: 0    High: 4    Medium: 11    Low: 3

Self-critique pass (sub-agent): Drafted: 20  Kept: 17 (+1 split = 18)  Generic: 3  Duplicate: 0

Time per phase: Phase 3 26 m (07:56-08:22) / Total ~45 m
Manifest plausibility: 64 entries, median gap ~15 s, 27 screenshots kept (23 linked here)

TOP 5 (ranked by impact × ease):
  1. F-H1 Undo silently reverts inspector edits. It loses engineering inputs
     without a trace, and the fix is one requestSnapshot() call.
  2. F-H4 Pump relief alert missing from the run warnings. "Converged, 2 warnings"
     hides a pump delivering 1 % of rated flow.
  3. F-H2 Inspector fields have no label association. This is an axe Critical gate
     failure, fixed in one helper used by every field.
  4. F-M1 The Cases matrix has no temperature or valve opening rows. It blocks
     the persona's core cold-start versus normal comparison.
  5. F-M2 Viscosity is not shown anywhere. The hand check that wins this persona's
     trust cannot be done in the app.
═══════════════════════════════════════════════════════════
```

Console: the only warnings were the accepted React Flow attribution warning, once per load (see memory
"React Flow attribution hidden"). One exception came from a browser password-manager extension
(`chrome-extension://…/bootstrap-autofill-overlay.js`), not from the app, and is not counted.

## Scenario script results

| Step | Result | Findings |
|---|---|---|
| 1 Physics: one pipe | **Pass**. Water: ΔP 0.233 bar, Re 52 405, v 1.00 m/s. VG 46: ΔP 1.365 bar, Re 393, laminar. All within ±5 % of pipe.md §3.3 | L2 |
| 2 Physics: temperature | **Fail** (physics passes). ΔP is 2.683 / 1.365 / 0.304 bar at 10 / 20 / 50 °C. ΔP ratios 1.966 and 4.490 against hand-calculated μ ratios (Walther, from fluid_utils data) of 1.970 and 4.559, within 1.5 %. The step fails because viscosity is not shown in the app, so this check cannot be done from the UI | M2 |
| 3 Build the skid | **Pass with findings**. 17 nodes, 20 pipes and a note. Converged on the first solve. Directional ports are blue (inlet) and red (outlet); bidirectional ports are grey | M9, L1, L3 |
| 4 Pump curve | **Fail**. No multi-point curve entry. The duty point is on the curve: H(61.6 L/min) = 56.2 m → ρgH = 4.807 bar, app 4.81 bar. Hydraulic power 0.49 kW and shaft power 0.66 kW match the hand check | M3 |
| 5 Physics: balances | **Pass**. J1: 61.6 + 61.6 in, 123.3 out (display rounding, < 0.1 %). Orifice branch: 0.177 + 0.047 + 0.177 = 0.401 bar against 2.56 − 2.16 = 0.40 bar. Whole loop: losses 4.806 bar against pump 4.807 bar | M5 |
| 6 Cases | **Fail**. Solve all gives every case its own results, shown without re-solving. The Cases matrix shows no temperature or regulator opening. Regulator opening: 12.8 % (10 °C), 11.3 % (20 °C), 18.3 % (50 °C) | M1, M8 |
| 7 Edit and keyboard | **Fail**. Copy, paste (new tag "Filter 2"), R rotate, Ctrl+D, Delete, undo ×3 and redo ×2 each reversed exactly one action. But undo also reverts earlier inspector edits. Multi-select by Shift/Ctrl+click: **not run**, because the browser tool's click modifiers do not send the keydown events React Flow listens for | H1 |
| 8 Every remaining equipment type | **Pass with findings**. Volumetric pump, check valve w/ orifice, calibrated restriction, remote control valve, 3-way temperature valve, pressure regulator, rupture disc, instrument (PIT), measurement tap and flow boundary (step 1): each has an inspector and a result. The PIT says it is not wired, and a model check reports that | H4, M10, L4 |
| 9 Results out | **Pass with findings**. The pipes CSV has units in the headers, one row per pipe and the same numbers as the screen. The `.wlf` has 28 nodes, 29 pipes and 3 cases. At 1280×720 the inspector and results are usable (canvas 624×320 px). A full repeat of steps 3-5 at 1280×720: **not run** (time); layout checked with the inspector and results open | M4, M7 |
| 10 Save, refresh, reopen | **Pass**. After the reload: 28 nodes, 29 pipes, 3 cases, and each case's tank temperature. Results of the non-base cases are not kept across the reload | — |
| E1 Invalid input (length) | **Partial**. 0, negative and empty are refused with a toast; text is blocked by the number field; 1e9 m is accepted. Flow and set pressure: **not run** (time) | M7 |
| E2 Closed valve / no path / no source | **Partial**. A positive-displacement pump against a near-closed valve does not hang, but its alert is missing from the run warnings. Isolated boundaries: no hang, and the model-check count rose. Loop with no source: **not run** (time) | H4 |
| E3 Solve ×5, edit during solve | **Pass**. 5 clicks sent 3 requests and showed one consistent result set. Edit during a solve: **not run**, because the solve takes 124 ms and cannot be interleaved by hand | — |
| E4 Refresh with unsaved changes | **Pass**. An edit made just before an immediate reload survived (auto-save) | — |
| E5 Temperature out of range | **Pass with finding**. The warning is shown after the run | M6 |

Steps not run all have a reason, so the not-run rule in `walflow.md` does not make the verdict Incomplete.
Physics deviations beyond tolerance: none. There is no `walflow-physics-reviewer` follow-up, except an optional look at L2.

## Walkthrough

### Thread A: one-pipe physics checks (steps 1-2)

A pressure boundary, a 100 m DN50 STD pipe (ID 52.48 mm, WT 3.91 mm, ε 0.045 mm, all shown in the inspector with
units) and a flow boundary set to draw 130 L/min. The Re and regime label ("52405 Turbulent", "393 Laminar") are
exactly what this persona wants to see.

![Water pipe results](screenshots/s1_water_pipe_results.jpg)
*Figure 1: Water, 20 °C: ΔP 0.233 bar, Re 52 405, v 1.00 m/s. The pipe reports 130.1 L/min for a set 130 L/min (L2).*

![VG 46 pipe results](screenshots/s1_vg46_pipe_results.jpg)
*Figure 2: ISO VG 46, 20 °C: ΔP 1.365 bar, Re 393, laminar.*

### Thread B: building the skid (steps 3-5)

Two centrifugal pumps with check valves, a 4-port junction, a PSV back to the tank, a filter, a cooler, a pressure
regulator, a 4-port header to three orifices, a 4-port return junction, a reducer and the return to a 4-port tank.

![Nodes placed](screenshots/s3_nodes_placed.jpg)
*Figure 3: Nodes placed. Port colours show the flow direction before connecting.*

![First solve](screenshots/s3_skid_first_solve.jpg)
*Figure 4: Converged on the first solve. The PSV return pipe runs through the Pump 1 ΔP label and the PSV set pressure (M9).*

![Pump setup](screenshots/s4_pump_setup_no_curve_table.jpg)
*Figure 5: Pump setup offers rated flow, rated head and rise to shut-off only (M3).*

![Pump results curve](screenshots/s4_pump_results_curve.jpg)
*Figure 6: The pump curve, system estimate and operating point are clear and correct.*

![Equipment table](screenshots/s5_equipment_table.jpg)
*Figure 7: Equipment table. Junction 2 shows 40.9 L/min (one branch) while Junction 1 shows the total (M5); the tank shows 0.65 L/min (L2).*

### Thread C: cases and keyboard editing (steps 6-7)

![Cases matrix](screenshots/s6_cases_matrix.jpg)
*Figure 8: Cases matrix after Solve all. No temperature or regulator opening rows; the status bar still says 08:05:27 (M1, M8).*

![Shift-click](screenshots/s7_shift_click_single_paste.jpg)
*Figure 9: Shift+click did not add to the selection in the tool, so only the cooler was copied (not counted as a finding, see the step table).*

![Paste rotate duplicate](screenshots/s7_paste_rotate_duplicate.jpg)
*Figure 10: Paste, rotate and duplicate worked. The regulator now reads "Set 5.0 bar(a)" after the undo, though 2.5 had been entered (H1).*

### Thread D: remaining equipment, exports, persistence (steps 8-10)

![Second line solve](screenshots/s8_second_line_solve.jpg)
*Figure 11: The second line solved; the banner names the components with warnings.*

![Warning details](screenshots/s8_warning_details.jpg)
*Figure 12: Warning details list two component warnings and one model check, but not the pump relief (H4).*

![Volumetric pump alert](screenshots/s8_volumetric_pump_alert.jpg)
*Figure 13: The red "Discharge pressure limit reached" alert appears only in the pump's own Results tab (H4).*

![Measurement tap](screenshots/s8_measurement_tap_overlap.jpg)
*Figure 14: Edit > Insert measurement tap works (50.43 bar(a)), but the tap was placed on top of Check Valve 2.*

![1280x720 results](screenshots/s9_1280x720_results.jpg)
*Figure 15: 1280×720 with the results panel open.*

![1280x720 inspector](screenshots/s9_1280x720_inspector.jpg)
*Figure 16: 1280×720 with the inspector open: usable, with the canvas reduced to 624×320 px.*

![After refresh](screenshots/s10_after_refresh.jpg)
*Figure 17: After the refresh, everything is back; fit view opens at 40 %.*

### Thread E: edge cases

![Length toast](screenshots/e1_length_toast_internal_name.jpg)
*Figure 18: The validation toast uses the internal key `length_m` (M7).*

![Lone boundaries](screenshots/e2_lone_boundaries.jpg)
*Figure 19: Two unconnected boundaries: no hang, and the model-check count rose to 3.*

![Temperature 150](screenshots/e5_temp_150_solve.jpg)
*Figure 20: Tank at 150 °C (ISO VG 46 is valid to 120 °C) solved with 3 warnings.*

![Temperature range warning](screenshots/e5_temp_range_warning.png)
*Figure 21: The range warning lists "Filter 1" twice and gives no range (M6).*

![a11y](screenshots/a11y_inspector_cases.jpg)
*Figure 22: State for the axe run that failed: pump inspector and Cases tab open (H2, H3).*

Other evidence kept in `screenshots/`: [e1_length_inspector.jpg](screenshots/e1_length_inspector.jpg).

### At the end of each thread, as the persona

- **Did it end clearly?** Yes for the physics and the solve. The numbers matched my hand calculations to the third decimal,
  which is the strongest thing WalFlow has going for it.
- **Would I come back?** Yes, but I would stop trusting undo after H1, and I would still keep a spreadsheet for the
  cold-start versus normal comparison (M1).
- **One thing to make it twice as easy?** A cases matrix with my own rows (temperature, PCV opening, header pressure at each bearing).

## Findings

### F-H1 Undo silently reverts earlier inspector edits
- **Layer:** Interaction. **Severity:** High. **Surface:** canvas + inspector, 1718×847, all panes. **Persona:** systems engineer.
- **Reproduce:** 1. Select Pressure Regulator 1 and set Set Point to 2.5 (Tab). 2. Select Cooler 1, Ctrl+C, Ctrl+V. 3. Ctrl+Z.
- **Observed:** The pasted cooler is removed and the regulator set point goes back to 5.0 bar(a). The same happened with Max Cv 40 → 50. Reproduced three times.
- **Expected:** Ctrl+Z removes only the paste. An inspector edit is either its own undo step or left alone.
- **Evidence:** [s7_paste_rotate_duplicate.jpg](screenshots/s7_paste_rotate_duplicate.jpg) (canvas label "Set 5.0 bar(a)"); JS snapshots: `reg: "Set 2.5 bar(a)"` after the paste, `"Set 5.0 bar(a)"` after the undo.
- **Suspected location:** [App.jsx:1210](../../../frontend/src/App.jsx#L1210) `updateNodeData` calls `setNodes` without `requestSnapshot()`. Undo restores the snapshot taken at the previous canvas action ([useCanvasHistory.js:46](../../../frontend/src/hooks/useCanvasHistory.js#L46)).
- **Smallest possible patch:** Call `requestSnapshot()` at the end of `updateNodeData` (base and case branches) and `updateEdgeData`. Add `cases` to the history snapshot so case-override edits undo too.

### F-H2 Inspector fields have no programmatic label (axe Critical)
- **Layer:** Architecture. **Severity:** High (gate). **Surface:** inspector of Centrifugal Pump 2, also seen with the Settings pane open.
- **Reproduce:** 1. Select a centrifugal pump. 2. Run `axe.run()`.
- **Observed:** `label` (5 number inputs: Rated Flow, Rated Head, Rise to Shut-off, Efficiency, NPSH margin) and `select-name` (Operating Status, Ramp during relief analysis) are Critical. The canvas page on its own has 0 Critical and 0 Serious.
- **Expected:** 0 Critical.
- **Evidence:** [a11y_inspector_cases.jpg](screenshots/a11y_inspector_cases.jpg); axe output: "Element does not have an implicit (wrapped) <label>".
- **Suspected location:** [SetupPanel.jsx:84-86](../../../frontend/src/components/panels/SetupPanel.jsx#L84-L86) `renderLabel` renders `<label>` with no `htmlFor`.
- **Smallest possible patch:** Give `renderLabel` an `htmlFor={`${id}-${propKey}`}`, and add `id={`${id}-${propKey}`}` to each input and select that follows it.

### F-H3 Colour contrast in the Cases matrix and case badges (axe Serious)
- **Layer:** Visual. **Severity:** High (gate rule; the self-critique pass would rate it Medium for this persona). **Surface:** results panel Cases tab and inspector badges.
- **Reproduce:** Open the Cases tab with a pump selected and run axe.
- **Observed:** Active case name input #fa8507 on #ffffff is 2.49:1. Active column header text #92400e on #c7ba9d is 3.69:1. The "Case variable" badge #b45309 on #fef0e1 is 4.48:1 at 11 px bold.
- **Expected:** ≥ 4.5:1.
- **Evidence:** [a11y_inspector_cases.jpg](screenshots/a11y_inspector_cases.jpg).
- **Suspected location:** Cases matrix header in [DataList.jsx](../../../frontend/src/components/panels/DataList.jsx) (around the case header cells); `.badge-case` style used by [PropertyBadge.jsx](../../../frontend/src/components/panels/PropertyBadge.jsx).
- **Smallest possible patch:** Use the darker accent text token for the active case name (not the brand orange). Darken `.badge-case` text by one step (≥ 4.5:1 on #fef0e1). Lighten the active header background.

### F-H4 A pump at its relief limit is missing from the run warnings
- **Layer:** Feedback. **Severity:** High. **Surface:** run banner and Details panel.
- **Reproduce:** 1. Pressure boundary → volumetric pump (defaults) → … → remote control valve (closes to 0.1 %) → boundary. 2. Run.
- **Observed:** The banner says "Converged, 2 warnings" (regulator, RCV). The pump delivers 1.45 of 100 L/min at its 50 bar(a) internal relief. That appears only as a red alert inside the pump's Results tab.
- **Expected:** The pump alert is listed in the banner count and the Details list, with a Show button.
- **Evidence:** [s8_warning_details.jpg](screenshots/s8_warning_details.jpg), [s8_volumetric_pump_alert.jpg](screenshots/s8_volumetric_pump_alert.jpg).
- **Suspected location:** The run-warning collection in [runStatus.js](../../../frontend/src/utils/runStatus.js) does not read the pump's discharge-limit alert; the alert is built only in the pump Results panel.
- **Smallest possible patch:** Add a `discharge_pressure_limit` code to the warning map in `runStatus.js`, and include it when the pump telemetry reports the limit reached.

### F-M1 The Cases matrix cannot show what the persona compares
- **Layer:** Architecture. **Severity:** Medium. **Surface:** results panel, Cases tab.
- **Reproduce:** Create "Cold start" (10 °C) and "Normal" (50 °C), then Solve all cases.
- **Observed:** The rows are fixed: system max/min pressure, sum of pump flows, total pump power, cavitation. There is no fluid temperature and no regulator or control valve opening; those can only be read by switching cases (12.8 % / 11.3 % / 18.3 %).
- **Expected:** Cases can be compared without switching: at least a temperature row and the opening of each control valve or regulator.
- **Evidence:** [s6_cases_matrix.jpg](screenshots/s6_cases_matrix.jpg).
- **Suspected location:** [DataList.jsx:1123](../../../frontend/src/components/panels/DataList.jsx#L1123) (fixed metric rows).
- **Smallest possible patch:** Add rows "Supply temperature [°C]" (from the tank or boundary telemetry) and one "<valve tag> opening [%]" row per control valve or regulator node, in the same row component.

### F-M2 Fluid viscosity is not shown anywhere
- **Layer:** Feedback. **Severity:** Medium. **Surface:** Settings > Drawing > Fluid dynamics; pipe Results.
- **Reproduce:** Choose ISO VG 46 and look for ρ, μ or ν at the operating temperature.
- **Observed:** No viscosity anywhere. Density appears only in a pump help sentence after a run.
- **Expected:** The pipe Results (next to Reynolds) or the fluid section show ρ and μ (or ν) at the pipe temperature, so a laminar hand check (ΔP ∝ μ) can be done.
- **Evidence:** [s1_vg46_pipe_results.jpg](screenshots/s1_vg46_pipe_results.jpg) (Re shown, μ not).
- **Suspected location:** The pipe telemetry rows in [ResultsPanel](../../../frontend/src/components/details/ResultsPanel.jsx).
- **Smallest possible patch:** Add "Density [kg/m³]" and "Dynamic viscosity [mPa·s]" rows to the pipe's Operational Telemetry from the fluid properties the solver already computes for Re.

### F-M3 No multi-point pump curve entry
- **Layer:** Architecture. **Severity:** Medium. **Surface:** centrifugal pump inspector.
- **Observed:** Only rated flow, rated head and rise to shut-off (a quadratic through the duty point, per centrifugal_pump.md §3.1). A six-point datasheet curve cannot be entered.
- **Expected:** Curve points can be pasted or typed.
- **Evidence:** [s4_pump_setup_no_curve_table.jpg](screenshots/s4_pump_setup_no_curve_table.jpg).
- **Suspected location:** backend `centrifugal_pump.py` model and the pump section of SetupPanel.
- **Smallest possible patch:** Structural (model change): an optional `curve_points` list fitted by least squares to the same quadratic, with a paste-from-clipboard table in the inspector. Needs confirmed requirements and a physics review.

### F-M4 Pipes table and CSV cannot be matched to the drawing
- **Layer:** Architecture. **Severity:** Medium. **Surface:** results panel Pipes tab; File > Export table as CSV.
- **Observed:** Rows are "Pipe 100…130" with no From/To columns. The CSV also drops NPS/size, schedule and pipe class.
- **Expected:** From/To (component tags) in both, and size/schedule/class in the CSV.
- **Evidence:** CSV header: `Type,Name,Flow [L/min],Velocity [m/s],ΔP [bar],P Start [bar(a)],P End [bar(a)],Temp [°C],Length [m]`.
- **Suspected location:** Pipes column definitions and the CSV builder in [DataList.jsx](../../../frontend/src/components/panels/DataList.jsx).
- **Smallest possible patch:** Add From and To columns (source and target node labels) to the pipes table and CSV, and write the NPS, schedule and pipe class values into the CSV.

### F-M5 Junction "Flow" in the Equipment table is inconsistent
- **Layer:** Feedback. **Severity:** Medium. **Surface:** Equipment tab.
- **Observed:** Junction 1 shows 123.3 L/min (total throughflow). Junction 2 shows 40.9 L/min (one outlet branch), while its canvas label shows 122.6 L/min.
- **Expected:** The same definition for every junction (total inflow), matching the canvas label.
- **Evidence:** [s5_equipment_table.jpg](screenshots/s5_equipment_table.jpg).
- **Suspected location:** The equipment-row flow for multi-port nodes in [DataList.jsx](../../../frontend/src/components/panels/DataList.jsx) (it takes one port's flow).
- **Smallest possible patch:** For junctions, show the sum of positive port inflows, the same value the canvas label uses.

### F-M6 The out-of-range temperature warning repeats names and gives no range
- **Layer:** Feedback. **Severity:** Medium.
- **Observed:** "temperature outside the range where the fluid properties are valid: Filter 1, Filter 1, Cooler 1 and 6 more." It starts lower-case, names Filter 1 twice, and gives neither the fluid nor its valid range (ISO VG 46: −21 to 120 °C).
- **Evidence:** [e5_temp_range_warning.png](screenshots/e5_temp_range_warning.png).
- **Suspected location:** [runStatus.js:9](../../../frontend/src/utils/runStatus.js#L9) and the name-list builder (no de-duplication).
- **Smallest possible patch:** De-duplicate the name list. Change the text to "Temperature outside the valid range of ISO VG 46 (−21 to 120 °C) at: …", taking the range from the fluid definition.

### F-M7 Length validation: internal field name, 1e9 accepted, truncated display
- **Layer:** Feedback. **Severity:** Medium. **Surface:** pipe inspector and Pipes table.
- **Observed:** 0 or negative gives the toast "length_m must be a positive number greater than zero." Empty gives "length_m cannot be empty or zero. Reverting to previous value." 1e9 m is accepted with no warning, and the table's Length cell shows "1000".
- **Expected:** The field's visible name ("Pipe Length") in messages; a plausibility warning above a limit (for example > 10 km); the full value visible in the table.
- **Evidence:** [e1_length_toast_internal_name.jpg](screenshots/e1_length_toast_internal_name.jpg).
- **Suspected location:** [SetupPanel.jsx:224](../../../frontend/src/components/panels/SetupPanel.jsx#L224) (`${field}` is the data key).
- **Smallest possible patch:** Pass the visible label into `validateAndCommit` and use it in `notify`. Add a `max` check with a warning toast. Widen the table Length input or right-align it with overflow scroll.

### F-M8 The status bar shows a stale run time and "Converged" for unsolved cases
- **Layer:** Feedback. **Severity:** Medium. **Surface:** status bar.
- **Observed:** After Solve all cases at 08:09 it still said "Converged · 08:05:27 AM". A newly created case with no results also showed "Converged · 08:05:27 AM".
- **Expected:** The time of the last solve of the active case, or "Not run yet" for a case without results.
- **Evidence:** [s6_cases_matrix.jpg](screenshots/s6_cases_matrix.jpg) (status bar).
- **Suspected location:** The run-status state in App.jsx is set by the single-run path only, not per case or by the batch solve.
- **Smallest possible patch:** Store the run status per case id and update it in the Solve all handler; show "Not run yet" when the active case has no telemetry.

### F-M9 Auto-routed pipes run through node labels
- **Layer:** Visual. **Severity:** Medium (self-critique: it hides values the persona must read). **Surface:** canvas.
- **Observed:** The PSV return pipe crosses the Pump 1 "ΔP … bar" line and the PSV "Set 20.00 bar(g)" text.
- **Evidence:** [s3_skid_first_solve.jpg](screenshots/s3_skid_first_solve.jpg).
- **Suspected location:** The edge path router (step edges) ignores label boxes.
- **Smallest possible patch:** Give node labels a canvas-coloured text halo (`paint-order: stroke; stroke: var(--color-bg-canvas); stroke-width: 3px`) so they stay readable over pipes.

### F-M10 The 3-way temperature valve defaults to Max Cv 0.1
- **Layer:** Interaction. **Severity:** Medium. **Surface:** 3-way temperature valve inspector.
- **Observed:** Default Max Cv 0.1, while the other valves default to 50. A newly placed valve throttles its line.
- **Expected:** A default Cv in line with the other valves.
- **Evidence:** Inspector dump: "Max Cv ; [0.1]".
- **Suspected location:** The default data for the three-way valve node type in the palette or node defaults.
- **Smallest possible patch:** Set the default `max_cv` to 50, the same as the linear control valve.

### F-L1 Connecting from an orifice outlet to a junction port fails silently
- **Layer:** Interaction. **Severity:** Low.
- **Observed:** Dragging from the Orifice 1 and Orifice 2 right ports to Junction 3 created no pipe, twice, with no feedback. Dragging from the junction to the orifice worked.
- **Suspected location:** The React Flow connection validation for bidirectional port pairs.
- **Smallest possible patch:** When a connection is rejected, show a toast saying why; accept both drag directions from and to bidirectional ports.

### F-L2 Small flow differences read like imbalances
- **Layer:** Feedback. **Severity:** Low (optional `walflow-physics-reviewer` look).
- **Observed:** A flow boundary set to draw 130 L/min reports 130.1 L/min (water, 20 °C). The Tank row shows "Flow 0.65 L/min", the net volumetric difference from the density change through the cooler (mass balances to 0.03 %).
- **Smallest possible patch:** For tanks, show the outflow and the return flow (or mass flow) instead of a net volumetric value. Show the boundary's set flow next to the delivered flow.

### F-L3 "Control Valve" is a manual throttle; the PCV is "Pressure Regulator"
- **Layer:** Architecture. **Severity:** Low.
- **Observed:** The palette card "Control Valve" offers only a fixed opening. A lube engineer looking for a PCV has to guess that "Pressure Regulator" is the controlling valve.
- **Smallest possible patch:** Palette subtitles: "Control Valve: fixed opening (manual)" and "Pressure Regulator: PCV, holds a set pressure".

### F-L4 Pressure instrument basis does not follow the global unit setting (corrected after the audit)
- **Layer:** Feedback. **Severity:** Medium (moved up after the user's review). **Surface:** instrument (PIT) inspector.
- **Correction:** The audit first logged "alarm limits have no units". That was wrong: the section header shows the unit ("Alarm limits [bar(a)]").
- **Observed (user):** After the global setting changes from bar(a)/psia to bar(g)/psig, the instrument's unit, value and limits stay absolute.
- **Cause:** By design today, each pressure instrument copies the global basis when it is created and then keeps its own Gauge/Absolute choice ([InstrumentSetup.jsx:20](../../../frontend/src/components/panels/InstrumentSetup.jsx#L20), [instrumentReadings.js:23](../../../frontend/src/utils/instrumentReadings.js#L23)). Seen in the code, not yet checked in the app: switching the basis does not convert limits already entered.
- **Smallest possible patch:** To decide. Follow the global basis until the user picks one on the instrument, and convert stored limits by the atmospheric pressure when the basis changes.

## Interaction Manifest (condensed; local time)

```
INTERACTION MANIFEST — canvas workspace (Persona: systems-engineer)
[✓] 07:56:49 Captured viewport size (1718x847)
[✓] 07:57:30 Signed in as test_alice (typed username + password, Enter)
[✓] 07:58:20 File > New drawing; typed title "Audit skid 2026-12-02"; chose "Inside Existing Project Folder"; Create
[✓] 07:58:40 Dragged Flow Boundary, Pressure Boundary; connected pipe
[✓] 07:59:10 Typed pipe length 100; set Draw, typed 130 L/min; Run → Converged -> screenshots/s1_water_pipe_results.jpg
[✓] 08:00:09 System fluid → ISO VG 46; Run -> screenshots/s1_vg46_pipe_results.jpg
[✓] 08:00:40 Typed temperature 10 / 50; Run ×2; read ΔP 2.683 / 0.304
[✓] 08:01-08:04 Placed 15 nodes by search + drag; set port counts (J1, J2, J3, tank = 4) -> screenshots/s3_nodes_placed.jpg
[✓] 08:04-08:05 Drew 20 pipes; Run → Converged -> screenshots/s3_skid_first_solve.jpg
[✓] 08:06 Pump inspector Setup/Results -> s4_pump_setup_no_curve_table.jpg, s4_pump_results_curve.jpg
[✓] 08:07 Junction port results; Equipment and Pipes tables read -> s5_equipment_table.jpg
[✓] 08:08 New case "Cold start" (typed), tank 10 °C; replaced control valve with pressure regulator; set point 2.5
[✓] 08:09 New case "Normal", tank 50 °C; Simulation > Solve all cases; Cases tab -> s6_cases_matrix.jpg
[✓] 08:10 Edit menu read; click + Shift/Ctrl+click; Ctrl+C/V -> s7_shift_click_single_paste.jpg
[✓] 08:11 Ctrl+V, R, Ctrl+D, Delete, Ctrl+Z ×3, Ctrl+Y ×2 (state verified after each) -> s7_paste_rotate_duplicate.jpg
[✓] 08:12 Reproduced undo reverting set point and Max Cv (H1)
[✓] 08:13-08:14 Placed and connected 9 more equipment types; Run; Details -> s8_second_line_solve.jpg, s8_warning_details.jpg
[✓] 08:14-08:15 Inspectors of every new type read; pump alert -> s8_volumetric_pump_alert.jpg; tap -> s8_measurement_tap_overlap.jpg
[✓] 08:16 File > Export table as CSV and Export .wlf (captured in page, no download)
[✓] 08:16 Resized to 1280x720; inspector + results -> s9_1280x720_results.jpg, s9_1280x720_inspector.jpg
[✓] 08:17 Ctrl+S; reload; verified 28/29/3 cases and case temperatures -> s10_after_refresh.jpg
[✓] 08:18 Typed 0, -5, 30, 1e9, empty, abc into Pipe Length -> e1_length_toast_internal_name.jpg
[✓] 08:19 Tank 150 °C; Run; Details -> e5_temp_150_solve.jpg, e5_temp_range_warning.png
[✓] 08:19 Run clicked 5× quickly (3 requests, one result)
[✓] 08:20 Edit + immediate reload (change kept); two lone boundaries; Run -> e2_lone_boundaries.jpg; deleted them
[✓] 08:21 axe-core runs (canvas; inspector + Cases; Settings) -> a11y_inspector_cases.jpg
[✓] 08:22 LCP/CLS after reload; INP over select / tab / run clicks
[✓] Console read after primary actions (only allowlisted React Flow warning)
[✓] Network: all /api/ requests 200 (17 checked after reload)
[✓] 08:22 Signed out test_alice
```

## Perfection roadmap

- **Quick wins (24-48 h):** H1 (requestSnapshot), H2 (htmlFor), H3 (contrast tokens), M6 (warning text), M7 (field labels in toasts), M10 (default Cv), L3 (palette labels), L4 (instrument pressure basis).
- **Structural (1-2 weeks):** H4 (warning collection), M1 (Cases matrix rows), M2 (fluid properties in results), M4 (From/To and CSV columns), M5 (junction flow definition), M8 (per-case run status), M9 (label halo or router), L1, L2.
- **Advanced polish:** M3 (multi-point pump curves, a model change that needs a physics review).

## Hold this in your hands

The physics is what makes this tool work. Every number I checked by hand matched to the third decimal, from Reynolds in a
single pipe to the whole loop's ΔP adding up to the pump head. The pump card with its curve and operating point is the kind of
honest object an engineer wants to pick up. What makes me put it down is the handling. Undo quietly took back a set point I
had typed. A pump sitting on its relief was reported as "2 warnings" about other things. And the cold-start versus normal
comparison, the reason I opened the tool, still sends me back to switching cases and writing numbers on paper. The core is
solid. Fix the edges, so the trust the core earns is not lost on undo and warnings.

## Cleanup and state

- Drawing "Audit skid 2026-12-02" is left in "WalFlow Test Team" (28 nodes, 3 cases) for re-walks; delete it or run the
  seed script with `--reset-drawings` when it is no longer needed.
- The browser draft restored at the start (from local storage) was left in place.
- `test_alice` was signed out at 08:22. Before the audit nobody was signed in on `localhost:5173`.
