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

The only place that holds the status. Every finding was checked against the code on 2026-12-02 (column **Check**).

| ID | Severity | Status | Check | Finding | Proposed solution | Owner | Phase | Source |
|---|---|---|---|---|---|---|---|---|
| U-04 | High | Open | Real | A pump at its discharge-pressure limit (internal relief) shows an alert only in its own Results tab; the run banner and Details list omit it. | Collect all equipment alerts (pump pressure cap, power limit, motor overload, flow boundary limits, flashing, cavitation) into the run warnings, each with a Show button. | orch, fe, test | 2 | UX audit 2026-12-02 |
| U-05 | Medium | Open | Real | The Cases matrix has no per-case fluid temperature and no control valve or regulator opening, so cases cannot be compared without switching. | Add a supply temperature row and one opening row per control valve / regulator, read from the stored per-case results. | fe | 2 | UX audit 2026-12-02 |
| U-06 | Medium | Open | Partly | Fluid viscosity (and density) at the operating temperature is not shown anywhere, so a hand check of ΔP against viscosity cannot be done in the app. | Density, dynamic and kinematic viscosity rows in the pipe Results next to Reynolds (data is already sent). | fe | 2 | UX audit 2026-12-02 |
| U-08 | Medium | Open | Real | The Pipes table and its CSV have no From/To columns; the CSV also drops NPS/size, schedule and pipe class. | From/To (component names) in table and CSV; size, schedule and class in the CSV. | fe, test | 2 | UX audit 2026-12-02 |
| U-09 | Medium | Open | Real | Equipment table junction "Flow" is inconsistent: one junction shows total throughflow, another one outlet branch, differing from its canvas label. | One shared helper for junction throughflow, used by both the canvas label and the table. | fe, test | 2 | UX audit 2026-12-02 |
| U-12 | Medium | Open | Real | The status bar keeps the time of the last single run after Solve all cases, and shows "Converged" for a case that has no results. | Status bar follows the active case: Solve all updates it; a case without results shows "Not run yet". | fe, test | 2 | UX audit 2026-12-02 |
| U-13 | Medium | Open | Real | Auto-routed pipes run through node labels, hiding values such as pump ΔP and the PSV set pressure. | Canvas-coloured halo behind node value text (CSS); no router change. | fe | 2 | UX audit 2026-12-02 |
| U-15 | Low | Review | Not seen in code | Dragging a pipe from an orifice outlet to a junction port fails silently; the reverse direction works. | Reproduce in the browser first to find the cause; in any case show a toast for every refused connection. | fe | 2 | UX audit 2026-12-02 |
| U-16 | Low | Open | Not a bug (display only) | Small volumetric differences read like imbalances: a flow boundary set to 130 L/min reports 130.1 L/min, and the tank row shows a net 0.65 L/min from the density change. | Physics is correct (mass is conserved). Tank net flow as mass flow (0 when balanced); flow boundary shows "set 130 L/min at <T> °C". | phys, fe | 2 | UX audit 2026-12-02 |

## Roadmap

| Phase | Entries | Why this order | Exit check |
|---|---|---|---|
| 2 | U-04, U-05, U-06, U-08, U-09, U-12, U-13, U-15, U-16 | Results and warnings the engineer reads to trust and compare numbers | Re-walk steps 5, 6, 8 and 9 of the systems-engineer script; gate green |

Commit each phase only when the user asks. The pump curve from datasheet points (audit finding U-07) is deferred to
the ROADMAP.md item "Pump Curve from Datasheet Points" (0.2.5).

## Plan

What each fix does and what gets better, in plain words. Order follows the roadmap.

### Phase 2: results you can trust and compare

**U-04 Important equipment alerts are hidden.**
- *Check:* Real, and wider than reported. Seven equipment alerts never reach the run banner:
  - pump at its pressure limit
  - pump power limit
  - motor overload
  - flow boundary limits
  - flashing in valves
  - cavitation
  - PSV cycling
- *Change:* The run summary collects all of these alerts. Each one has a "Show" button that selects the component.
- *Better:* After a run, the top banner tells you about every problem. You no longer have to open each component to find one.

**U-05 Cases cannot be compared side by side.**
- *Check:* Real. The per-case results already hold the temperature and the valve openings.
- *Change:* Add a temperature row and one opening row (%) per control valve or regulator to the Cases table.
- *Better:* One look shows how the system reacts in each case (e.g. a regulator at 12.8 % at 10 °C and 18.3 % at 50 °C), without switching cases.

**U-06 Density and viscosity are not shown.**
- *Check:* Partly. The app computes and uses them (Reynolds number) but never displays them.
- *Change:* Show density, dynamic viscosity and kinematic viscosity in the pipe results, next to the Reynolds number. No backend change.
- *Better:* Engineers can check the pressure drop by hand and see how temperature changes the fluid.

**U-08 Pipe list and export lack key information.**
- *Check:* Real. The table already shows size, schedule and class, but the CSV export does not. Neither has From/To.
- *Change:* Add "From" and "To" (component names) to the table and the CSV. Add size, schedule and class to the CSV.
- *Better:* The exported file tells you where each pipe runs and what it is made of. It can go straight into a line list or a report.

**U-09 Junction flow differs between table and drawing.**
- *Check:* Real. The table shows one outlet; the drawing shows the total.
- *Change:* Both use the same calculation (total flow through the junction).
- *Better:* The table and the drawing show the same number for each junction.

**U-12 Status bar shows old run information.**
- *Check:* Real. "Solve all cases" never updates the status bar.
- *Change:* The status bar shows the state of the case you are looking at. Solve all updates it, and a case that has not been solved says "Not run yet".
- *Better:* The status bar never says "Converged" for results that do not exist.

**U-13 Pipes hide values on the drawing.**
- *Check:* Real. Value labels have no background, and the pipe router does not avoid them.
- *Change:* Draw a thin background-coloured outline (halo) around label text. It keeps to the canvas value rules in the design system.
- *Better:* Values such as pump ΔP or PSV set pressure stay readable even when a pipe runs behind them.

**U-15 Connecting orifice to junction sometimes fails silently.**
- *Check:* Not seen in the code. The connection rules allow it. It may be a "port already used" case or a drag hit-area problem, and it must be reproduced in the browser first.
- *Change:* Find and fix the cause. In any case, every refused connection shows a short message with the reason.
- *Better:* A connection either works or tells you why not. The user is never left guessing.

**U-16 Small flow differences look like errors.**
- *Check:* Not a bug. The water warms slightly through friction, so the same mass takes a little more volume (130.0 → 130.1 L/min). Mass balances to 0.03 %. A physics reviewer will confirm.
- *Change:* Show the tank's net flow as mass flow, so a balanced tank shows 0. The flow boundary shows its set value with the temperature it applies at.
- *Better:* Balanced systems look balanced. Users do not lose time chasing differences that are only thermal expansion.

## Details

### UX audit 2026-12-02, systems engineer ([report](docs/audit/2026-12-02-systems-engineer/report.md), verdict Fail)

| ID | Details | Where | Test |
|---|---|---|---|
| U-04 | Volumetric pump at its 50 bar(a) internal relief delivering 1.45 of 100 L/min; the banner "Converged, 2 warnings" lists only the regulator and the remote control valve. `summarizeStats` reads only `stats`; node alerts live in node telemetry (`pressure_cap_reached`, `power_limited`, `motor_overload`, flow boundary `pressure_cap_reached`/`suction_limit_reached`, `flashing_warning`, cavitation, PSV `cycling`). The warning count changes, so existing run-status tests change. | [runStatus.js:23](frontend/src/utils/runStatus.js#L23), [simulation_service.py:384](backend/services/simulation_service.py#L384) | Scenario: Vitest on the run-warning builder with pump telemetry at the limit |
| U-05 | Rows today: system max/min pressure, sum of pump flows, total pump power, cavitation. Regulator opening seen only by switching cases: 12.8 % (10 °C), 11.3 % (20 °C), 18.3 % (50 °C). `displayCases` keeps full per-case telemetry. | [DataList.jsx:1091](frontend/src/components/panels/DataList.jsx#L1091), `displayCases` [DataList.jsx:544](frontend/src/components/panels/DataList.jsx#L544) | Scenario: Vitest, rows present for a valve node |
| U-06 | Density appears only in a pump help sentence after a run. Port telemetry already carries density and viscosity; Reynolds is computed from them in the pipe block. | [GenericDetails.jsx:125](frontend/src/components/details/GenericDetails.jsx#L125) | Gate |
| U-08 | CSV header today: Type, Name, Flow, Velocity, ΔP, P Start, P End, Temp, Length. NPS string logic is inline in the row component; extract it for the CSV. | Rows [DataList.jsx:779](frontend/src/components/panels/DataList.jsx#L779), CSV [DataList.jsx:892](frontend/src/components/panels/DataList.jsx#L892) | Scenario: Vitest on the CSV builder |
| U-09 | Junction 1 row 123.3 L/min (total); Junction 2 row 40.9 L/min (one branch), canvas label 122.6 L/min. Table uses `outlets[0].flow_rate`; canvas sums positive port flows. | [DataList.jsx:758](frontend/src/components/panels/DataList.jsx#L758), [JunctionNode.jsx:41](frontend/src/components/nodes/JunctionNode.jsx#L41) | Scenario: Vitest, junction row equals the canvas label value |
| U-12 | After Solve all at 08:09 the status bar still read "Converged · 08:05:27 AM", also on a new unsolved case. Only the single-run path sets `lastStats`/`lastRunAt`; the batch path fills `batchResults`/`batchStats`. | [useWebSocketSimulation.js:114](frontend/src/hooks/useWebSocketSimulation.js#L114), [DataList.jsx:506](frontend/src/components/panels/DataList.jsx#L506), [App.jsx:491](frontend/src/App.jsx#L491) | Scenario: Vitest |
| U-13 | The PSV return pipe crosses the Pump 1 "ΔP … bar" line and the PSV "Set 20.00 bar(g)". `.node-readout` has no background or halo; edges use `getSmoothStepPath` without obstacle awareness. | [index.css:2096](frontend/src/index.css#L2096), [NodeReadout.jsx](frontend/src/components/nodes/NodeReadout.jsx) | Gate |
| U-15 | Failed twice from orifice port-1 to a junction port; junction to orifice worked. Code allows it (both neutral, loose mode); suspects: junction port already taken, or handle hit-test source-to-source. Only same-role and port-taken refusals produce a message. | [networkValidation.js:154](frontend/src/utils/networkValidation.js#L154), [App.jsx:1166](frontend/src/App.jsx#L1166) | Scenario: Vitest on the connection check |
| U-16 | Mass balances to 0.03 %, so within physics tolerance; a presentation question. Set flow is volumetric at the boundary temperature; friction heating changes density downstream. Tank net sums volumetric port flows. Ask `walflow-physics-reviewer` to confirm 130.1 vs 130 L/min. | [flow_boundary.py](backend/simulation/equipment/flow_boundary.py), [nodeReadouts.js:58](frontend/src/utils/nodeReadouts.js#L58) | Review first |
