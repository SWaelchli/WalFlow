# WalFlow Roadmap & Feature Backlog

This document outlines planned features, overlays, and enhancements for the WalFlow hydraulic simulator, grouped by the release they are planned for.

| Release | Scope |
|---|---|
| **0.2.3** | Current: relief and pump fixes, canvas library upgrade, dependency security fixes. |
| **0.2.4** | UI and workflow: dark mode, drawing copies, pipe classes in the Project Manager, stagnant sections, bundle size. |
| **0.2.5** | Results and data entry: valve opening instrument, CSV reports, pump and valve curves from datasheet points, certified relief capacity. |
| **0.3.0** | Physics depth I: elevation, fittings, plausibility warnings, multiple fluids per drawing; a file format change is allowed. |
| **0.3.1** | Physics depth II: pump viscosity correction, control valve trims and choked flow. |
| **0.3.x** | Collaboration: default settings per user and project, drawing revisions. |
| **Later** | Not scheduled yet. |

Items move between releases as priorities change. 0.2.x releases add features without a file format change.

---

## 0.2.4

### 🎨 Canvas & Overlays

- [x] **🌙 Dark Mode**
  * **Concept:** A light / dark / system theme setting for the whole app (shell, panes, inspector, results, dialogs and canvas).
  * **Implementation notes:** dark values for the colour tokens in `design-system/walflow/MASTER.md` and `src/index.css`; the canvas follows through the `colorMode` prop of `@xyflow/react` 12 and its `--xy-*` variables; equipment symbols, `NodeReadout` and `StatusBadge` keep their contrast; the setting lives in Settings and is remembered per user.
  * **Engineering Value:** Easier on the eyes in control rooms and during long sessions.
  * **Done in 0.2.4:** Theme setting Light / Dark / System (default Light) in Settings > Global, stored per user; dark colour tokens in MASTER.md and `index.css`, all component colours on tokens (style guard), canvas via `colorMode`, dark logo variant, text contrast ≥ 4.5:1 on every background in both themes.

- [x] **💤 Stagnant Sections in the User Interface**
  * **Concept:** Mark ports and pipes that the solver flags `stagnant: true` (sections shut in by a stopped PD pump, a check valve without flow or a closed relief device, see Undefined Pressure in Stagnant Branches) with a "shut in" flag, and grey out their values in the data list, so an assumed zero-flow pressure and temperature do not read as calculated results.
  * **Today (2026-11-05):** the flag is in the telemetry; the frontend does not show it. Temperature in Stagnant Sections (Later) stays separate; the flag marks the assumed pressure and temperature alike.
  * **Done in 0.2.4:** "Shut in" badge on fully shut-in nodes and in the data list and results; assumed pressure and temperature muted per flagged side (a seated check valve or closed PSV is shut in on one side only); shut-in pipes left out of the heatmap; a "Shut in" CSV column. Temperature in Stagnant Sections stays open.

### 📁 Project Management & Collaboration

- [x] **📄 Create a Drawing as a Copy**
  * **Concept:** Let users explicitly create a new drawing as a copy of an existing one. Every other new drawing starts empty.
  * **Today:** only the admin area has a duplicate action (`POST /api/admin/diagrams/{id}/duplicate`); regular users have none.
  * **Engineering Value:** Variants of a system can start from an existing drawing without redrawing it.
  * **Done in 0.2.4:** `POST /api/diagrams/{id}/copy` copies the saved version of any drawing the user can open; the copy belongs to the user and goes into a project they are a member of, or none. File > Make a copy… and a copy button on each row in the Drawings pane and the Project Manager open one dialog (name, project).

- [x] **🧰 Allowed Pipe Classes in the Project Manager**
  * **Concept:** Let project owners change the allowed pipe classes in the Project Manager modal.
  * **Today:** they can only be changed in the sidebar, under Settings › Project.
  * **Decided:** adds to it; both show one shared editor.
  * **Done in 0.2.4:** `AllowedPipeClassesEditor` is used in Settings › Project and in a new Allowed Pipe Classes section of the Project Manager; owners edit, other members see it read-only; a change to the active project applies to the open drawing at once.

### ⚙️ Physics & Simulation

- [x] **💧 Draw Suction Limit Defaults to the Vapour Pressure**
  * **Problem:** a draw (flow boundary) has a minimum suction pressure of 0 bar(a) by default. A real draw cannot pull a liquid below its vapour pressure (water at 20 °C: about 0.023 bar(a)), so with the default a starved draw holds its port at a pressure the liquid cannot reach.
  * **Plan:** make the default minimum suction pressure the vapour pressure of the drawing's fluid at the draw's temperature, kept as a user value when set. Check whether saved drawings store the value or rely on the default: drawings that rely on it change their results when a draw is on its limit, so the changelog must say so. No file format change.
  * **Done in 0.2.4:** `min_suction_pressure_bara` unset/`null` defaults to the fluid's vapour pressure at the draw's arriving fluid temperature (keeping the last drawing temperature on temporary reversal); explicit values including `0` are kept, and new flow boundaries leave the field blank in the inspector with the vapour pressure shown as a placeholder. Flow-boundary complementarity smoothing uses `FLOW_LIMIT_FB_EPSILON = 1e-5` so slightly shifting vapour-pressure limits stay smooth for Newton. No file format change.

### 🐛 Maintenance

- [x] **📦 Bundle Size and Chunk Warnings**
  * **Problem:** the build warns that the app chunk is 698 kB (limit 600 kB) and about a circular chunk between `vendor-charts` and `vendor-flow`. Both predate the `@xyflow/react` 12 upgrade and cost nothing at run time today.
  * **Plan:** lazy-load dialogs and the catalogue and admin pages to split the app chunk, and fix the `manualChunks` rules so the d3 modules shared by the charts and the canvas land in one chunk.
  * **Done in 0.2.4:** dialogs, the catalogue page and the shared `vendor-d3` chunk were already in place (circular warning gone), but the app chunk had grown to 723 kB. A source-map breakdown showed Phosphor icons (134 kB) and axios (52 kB) still in it: they now have their own vendor chunks, and the five chart detail views load on demand, which also keeps `vendor-charts` (307 kB) off the first load. App chunk 516 kB, no build warning, limit kept at 600 kB.

- [x] **⏱️ Faster Solve When Opening Large Drawings**
  * **Problem:** after the frontend work in 0.2.3, the backend solve sets the time until results show when the Large Reference Network opens: about 1.05 s in-process (two full solves because of the relief valves, 51 hydraulic passes), about 1.4 s over the WebSocket (production build, corporate PC, 2026-12-01).
  * **Findings:** `_update_telemetry` (53 calls) and `_propagate_properties` (30 calls) take about 75 % of the solve. About 0.35 s more is lost between the in-process solve and the WebSocket round trip; the cause is unknown (dev server with `--reload`, thread pool or machine noise).
  * **Plan:** check whether the two functions can run less often without changing results, and find the WebSocket overhead (`walflow-performance` skill: measured faster, physics unchanged, physics review). Goal: results in about 1.0 s.
  * **Done in 0.2.4:** goal met by the 0.2.4 solver work (flow boundary limit as a complementarity row, faster property passes). Cold solve of the Large Reference Network with relief passes now 0.48 s best in-process (corporate PC, 2026-12-07; runs vary up to 1.6 s with machine load). Network build, KPIs and JSON encoding together take under 15 ms, so they do not explain the WebSocket gap. No further change made.

---

## 0.2.5

### ⚙️ Physics & Simulation

- [ ] **📈 Pump Curve from Datasheet Points**
  * **Concept:** Enter a centrifugal pump curve as several (flow, head) points in a table in the pump inspector, with paste from the clipboard (e.g. columns copied from a datasheet or spreadsheet), and fit the model curve through them. Today the curve cannot be entered point by point (UX audits 2026-10-28 and 2026-12-02, deferred from the findings list).
  * **Implementation notes:** backend fit in the pump model and its `.md`; frontend point table and clipboard paste parser in the pump inspector. Tests: reference rows for the fitted curve through datasheet points in the pump's unit tests (keep the pump in `PUMP_DATA`), Vitest cases for the paste parser.
  * **Engineering Value:** Models a real pump from its vendor datasheet without hand-deriving curve coefficients.

- [ ] **📈 Valve Curve from Datasheet Points**
  * **Concept:** Enter a valve's flow characteristic as (opening %, flow coefficient) points in an optional table in the valve inspector, with paste from the clipboard (two columns from a datasheet or spreadsheet; tab, semicolon or comma separated, decimal comma accepted) and rows added or removed by hand. The coefficient column takes Cv, Kv or % of max Cv (unit switch). For the control valve, regulator, remote control valve and 3-way TCV (both ports); check valves, PSVs, rupture discs and orifices have no opening and stay as they are.
  * **Today (2026-12-07):** every valve is linear, $C_v = C_{v,\max} \cdot x/100$; no tabular curve input exists for valves or pumps.
  * **Model:** with a table, $C_v(x)$ is piecewise-linear through the points (passes exactly through each datasheet point); without one, today's linear law is kept, so existing drawings are unchanged and the file format stays. Validation: at least 2 points, openings within 0–100 % and ascending, Cv non-decreasing with opening (the regulator and remote control valve solvers need a monotonic $C_v(x)$). Max Cv becomes the Cv of the highest point and is shown read-only while a table is set.
  * **Implementation notes:** build together with Pump Curve from Datasheet Points: one shared point-table component and paste parser, pump first. Backend interpolation in the four valve models and their `.md`; the Flow–Cv chart in the valve detail view also shows the entered points. Tests: reference rows for interpolated Cv in the valve unit tests, a property test that Cv is monotonic in opening, Vitest cases for the paste parser and the Cv/Kv/% conversion.
  * **Relation to 0.3.1:** this is the user-defined part of Control Valve Trim Curves; built-in characteristics (equal %, quick opening) and choked flow stay there.
  * **Engineering Value:** Models a real control valve or regulator from its vendor Cv table instead of assuming a linear trim.

- [ ] **🏷️ Certified Relief Capacity Input (PSVs & Rupture Discs)**
  * **Concept:** Optional "certified capacity (L/min)" field from the valve datasheet / nameplate (API 526 orifice letter, ASME-stamped capacity). When set, capacity utilisation and overcapacity use it instead of the Cv-derived rated flow.
  * **Engineering Value:** Matches the relief study to the purchased valve; the Cv-derived value (B1c) stays the default when no certified figure is known.

### 📊 Analytics & Telemetry

- [ ] **📏 Valve Opening Instrument**: Add instrument functionality to measure valve opening (control valves, regulators, 3-way TCV), so the opening of each valve can be compared per operating case in the Measurements tab, with alarm limits like the other instruments.

- [ ] **📤 Rework of CSV Reports**
  * **Concept:** Today File › Export results as CSV (.zip) or as Excel (.xlsx) writes all five results tables (Pipes, Equipment, Cases, Relief, Measurements) for every case, in display units. Still open: an export dialog with scope settings (which lists, active case or all cases, selected items or the whole drawing, units as displayed or SI) and per-equipment results.
  * **Implementation notes:** one command in the File menu opening a dialog (per the `walflow-ui-layout` skill); the table builders are already shared in `utils/resultsExport.js`; Vitest cases per scope.
  * **Engineering Value:** Results go into reports and spreadsheets without copying tables by hand.

---

## 0.3.0

### ⚙️ Physics & Simulation

- [ ] **⛰️ Pipe Elevation & Fittings Losses**
  * **Concept:** Per-pipe elevation change ($\rho g \Delta Z$ term) so suction lift, siphons and NPSH at an elevated pump can be modelled, plus a fittings $\Sigma K$ (or equivalent length) per pipe and a tank-outlet entrance loss ($\approx 1.5\,\rho v^2/2$). Steady-state only.
  * **Status (B6 decision, 2026-10-15):** not implemented. Today only tanks have an elevation, pipes are straight-pipe Darcy-Weisbach, and the in-app help documents these limits. New fields would be optional (no file format bump).

- [ ] **🧪 Validation: Jeppson PRV Networks**
  * **Concept:** Example drawing and literature test for Jeppson, *Analysis of Flow in Pipe Networks* (1976), Example 1, pp. 86–87 (AFT Fathom Verification Case 60): 7 pipes, 2 reservoirs, a pump and an active pressure-reducing valve (`linear_regulator`, PRV mode). New `Example_Jeppson_PRV_Network.wlf` and a test next to the existing Jeppson tests in `test_literature_networks.py`: pipe flows and friction losses, junction heads, valve active at its setting. Then Example 2 (Case 66, PRV closed as a check valve) and Problem 12 (Case 65, two PRVs) once their roughness is settled; Problem 11 (Case 64) uses Hazen-Williams, loose tolerance or not at all. Inputs and published results are in the private `walflow-references/notes/JEPPSON-1976.md`; plan in `docs/audit/2026-12-04-physics-validation/assessment.md`.
  * **Depends on:** Pump Curve from Datasheet Points (0.2.5): Jeppson's pump is three points whose curve rises then falls ($H = 4 + 70Q - 24Q^2$, ft and cfs), which the quadratic $H_0 - kQ^2$ cannot follow; the fit must pass through the points. Pipe Elevation (above): junction elevations differ (20 ft and 50 ft), and the PRV setting is a head at its own elevation.
  * **Engineering Value:** A published network check of the regulator and of a pump on a datasheet curve.

- [ ] **📒 Fitting Loss Coefficient (K) Catalogue and Junction Port Losses**
  * **Concept:** A new "Fitting K factors" tab on `/catalogue`, next to the geometric fitting and schedule libraries (that tab to be renamed so it reads as geometry only). Entries per source (built-in Crane TP-410, user sets), rows per fitting type (tee run / branch, elbow, bend, entrance, exit, ...) with a method: fixed K, Crane $n\,f_T$ ($f_T$ from the connected pipe size), later Hooper 2-K and Darby 3-K for viscous fluids at low Re. The multi-port junction gets an optional constant K per port, picked from a tee row with a run / branch role per port (copied into the node like the control valve style); the default stays an ideal junction.
  * **Notes (2026-10-26):** tables give K per path, the junction needs K per port. Splitting Crane as run end $10\,f_T$ and branch end $50\,f_T$ reproduces run-run $20\,f_T$ and run-branch $60\,f_T$ for single-feed patterns; merging and dividing flow stay approximate. Per-pipe fittings $\Sigma K$ (see Pipe Elevation & Fittings Losses) can use the same catalogue. Every seeded value needs a `standard-verification` check; Hooper and Darby are new register entries.
  * **Fix first (2026-10-27):** a few solver spots still take a node's first inlet as its upstream side: `_edge_weights` (inlet volume flow factor from `src.inlets[0].density`) and `_get_node_p_out` (density and viscosity from `node.inlets[0]`). Harmless for the ideal junction today, which has no pressure term, but a junction with a K per port would read the fluid of whichever pipe was drawn in first. Base them on the port the flow enters by (as `Pipe.upstream_port` does), with a drawn-direction test on a junction carrying port losses and streams at different temperatures.
  * **Engineering Value:** Traceable fitting losses from one library instead of hand-placed restrictions on branches.

- [ ] **🚦 Plausibility Warnings**
  * **Concept:** Non-blocking result warnings, shown in the status chip panel and the result banners: centrifugal pump run-out and minimum flow (% of rated / BEP), pipe velocity above a limit per service (e.g. suction, discharge, return), operating pressure or temperature above the pipe class P-T rating, and fluid temperature outside the property data range (`temperature_out_of_range` is already in `physical_validity`).
  * **Status (B4a decision, 2026-10-15):** moved out of the audit. The backend flags for NPSH, fluid range and motor overload exist; thresholds (velocity limits, % of rated flow) need a decision before building the UI.

- [ ] **🧪 Multiple Fluids per Drawing (Separate Loops)**
  * **Concept:** Pick the fluid on each pressure boundary instead of one system fluid for the whole drawing, so loops that are not connected can carry different liquids. Example: a lube oil loop through a cooler and the cooling water loop on its other side, solved together. A pre-solve check finds every connected network and rejects any network fed by more than one fluid (an input error that names the boundaries involved), because mixing is not modelled.
  * **Today (2026-11-24):** one system fluid per drawing (`global_settings.fluid_type`); tanks always use it, and a per-tank `fluid_type` in old files is ignored (`graph_parser.py`).
  * **To decide:** whether tanks and flow boundaries also get a fluid picker or take the fluid of their network; whether "system fluid" stays as the default choice; what a network with no pressure boundary uses; how a heat exchanger couples the two loops (today its utility side is an infinite-capacity medium, see Direction-Dependent Heat Exchanger Behaviour); whether this needs a file format bump.
  * **Later:** mixing of different liquids at junctions (mixture properties) as a separate feature.
  * **Engineering Value:** Lube oil, seal oil and cooling water systems in one drawing, with one simulation run.

---

## 0.3.1

### ⚙️ Physics & Simulation

- [ ] **🛢️ Pump Viscosity Correction (HI 9.6.7)**
  * **Concept:** Correct centrifugal pump head, flow and efficiency for viscous fluids (Hydraulic Institute 9.6.7 correction factors $C_H$, $C_Q$, $C_\eta$ from the water curve). Today the curve is head-based (B1a), so density is handled, but viscosity does not change the curve.
  * **Engineering Value:** Realistic duty points for cold lube and seal oils (VG32 to VG220), where the uncorrected water curve over-predicts head and efficiency.

- [ ] **🎛️ Control Valve Trim Curves, Choked Flow & Cavitation (IEC 60534 $F_L$, $F_F$)**
  * **Concept:** Custom inherent flow characteristics (equal percentage, quick opening, linear) as $C_v(x)$ curves over the valve opening $x$, plus the liquid pressure-recovery factor $F_L$ and critical pressure ratio $F_F$ per valve: choked-flow limit $\Delta P_{\max} = F_L^2 (P_1 - F_F P_v)$, flashing and cavitation onset indices.
  * **Scope note (2026-12-07):** user-entered $C_v(x)$ tables move to Valve Curve from Datasheet Points (0.2.5); this item keeps the built-in characteristics and $F_L$ / $F_F$.
  * **Status (B1d, 2026-10-14):** valves, regulators and orifices only flag an outlet pressure below the vapour pressure (`flashing_warning`); the flow is not limited by choking.
  * **Engineering Value:** Valve sizing and correct capacity across the opening range, and choked-flow limits at high $\Delta P$.

---

## 0.3.x

### 📁 Project Management & Collaboration

- [ ] **⚙️ User & Project Hierarchical Default Settings**
  * **Concept:** Configurable standard component parameter defaults (e.g., default pipe length, default tank temperature, default pipe diameter) customizable at both the User level and Project level.
  * **Evaluation & Fallback Hierarchy:**
    * `1. Project Setting / Default`: If configured at the project level, use project default value.
    * `2. User Setting / Default`: Elif configured in user settings, use user preferred default value.
    * `3. App Default`: Else fall back to system built-in application default value.
  * **Engineering Value:** Streamlines model building by eliminating repetitive property adjustments for standard project or user engineering conventions.

- [ ] **🔖 Drawing Revisions**
  * **Concept:** Release a revision of a drawing, which is permanently saved as read-only. The work-in-progress version can always be modified. A drawing can store multiple revisions, e.g. Rev 00, Rev 01, Rev 02, Rev A, Rev B.
  * **Engineering Value:** Issued revisions stay on record exactly as released while work on the drawing continues.

---

## Later

### 🎨 Canvas & Overlays

- [ ] **🛡️ Overpressure Safety Zone Overlay (`SafetyBoundsOverlay`)**
  * **Concept:** Boundary shading defining isolated pressure zones and component design pressure limits (MAWP - Maximum Allowable Working Pressure) across the diagram canvas.
  * **Visuals & MAWP Alerts:** Semi-transparent shaded region boundaries grouped by high-pressure, pilot-pressure, and tank-return lines, with dynamic visual red flash and warning badges (`⚠️ P > MAWP`) when a component or low-pressure line experiences pressure exceeding its rated MAWP limit.
  * **Engineering Value:** Provides clarity in complex P&ID diagrams with multiple pressure levels (e.g., main supply circuit vs. pilot control circuit vs. drain/tank return) and alerts engineers to structural overpressure risks.

### ⚙️ Physics & Simulation

- [ ] **🔄 Hydraulic Power Recovery Turbine (Expander)**
  * **Concept:** Add a hydraulic turbine / expander component to model energy recovery from high-pressure liquid letdown streams. Operates as the inverse of a centrifugal pump, extracting hydraulic head to calculate recovered mechanical shaft power ($P_{\text{shaft}} = \eta \cdot \rho g Q H$) rather than dissipating energy as waste heat across a throttling valve.
  * **Implementation notes:** Backend equipment model in `backend/simulation/equipment/` with steady-state head-extraction vs. flow characteristic curve ($\Delta H = -f(Q)$) and efficiency $\eta$; telemetry output for generated power; equipment documentation `.md`; frontend node, inspector, and palette registration.
  * **Engineering Value:** Essential for energy efficiency audits and modeling power recovery in high-pressure letdown stations, reverse osmosis units, and process loops.

- [ ] **🚰 Pressure-Dependent Demand**
  * **Concept:** A demand whose draw-off depends on the local pressure (orifice or emitter to atmosphere, $Q = K\sqrt{\Delta p}$), next to the fixed demand of the flow boundary.
  * **Today:** the flow boundary set to draw is a fixed demand (`flow_boundary.md`, "Not modelled").
  * **Engineering Value:** Leakage, sprinklers and outlets in distribution networks whose flow follows the network pressure.

- [ ] **🔱 Flow-Ratio Dependent Tee Losses (Idelchik / Miller)**
  * **Concept:** Tee loss coefficients for the combining and dividing flow patterns from Idelchik (diagrams 7-x) and Miller, as a function of flow ratio, area ratio and branch angle. Geometry fixes the run and branch legs; the flow pattern is found from the solved flow signs. 3-port tees only (crosses where data exist); larger headers keep the constant K per port.
  * **Notes (2026-10-26):** a leg's loss depends on the flows in the other legs, which couples the junction's edges in the Jacobian (today one diagonal entry per edge). Pattern switches at flow reversal need smoothing near zero flow for Newton convergence. The run coefficient in combining flow can be negative (ejector effect). Needs its own validation cases from the tables.
  * **Engineering Value:** Realistic header and manifold distribution where the tee losses decide the flow split.

- [ ] **🔁 Direction-Dependent Control Valve Behaviour (Flow to Open / Flow to Close)**
  * **Concept:** A globe control valve behaves differently with flow under the plug (flow to open) and over the plug (flow to close): $C_v$ and $F_L$ per direction, and the flow-to-close stability limit near the seat (plug slam at small openings). Each valve gets a flow-direction setting (flow to open / flow to close) for its forward direction; reverse flow through the valve uses the other set.
  * **Today (2026-10-27):** the linear control valve and the remote control valve use the same law in both directions (`linear_control_valve.md` reverse-flow notes). Their ports keep the inlet / outlet role (see Neutral Ports), so the direction model needs no drawing change.
  * **Open:** source of the per-direction data (IEC 60534-2-1 $F_L$ tables per flow direction, vendor data) via `standard-verification`; whether the style catalogue (IEC 60534-2-1 Table D.2) gets a direction column.
  * **Engineering Value:** Correct capacity and choked-flow limits for valves installed or operated against their design flow direction.

- [ ] **🔥 Direction-Dependent Heat Exchanger Behaviour**
  * **Concept:** A heat exchanger's process nozzles have fixed roles; with a finite utility stream, reversing the process flow turns counter-current into co-current (or the reverse), which lowers or raises the effectiveness. Model the utility side as a finite capacity rate with its own flow direction, and the flow arrangement (counter-current, co-current, cross-flow, TEMA shell passes), and pick the effectiveness-NTU relation from the actual flow direction.
  * **Today (2026-10-27):** the utility side is an infinite-capacity medium ($C_{\min}/C_{\max} \to 0$), where every arrangement has the same effectiveness, so forward and reverse flow give the same duty (`heat_exchanger.md` reverse-flow note). The ports keep the inlet / outlet role (see Neutral Ports).
  * **Engineering Value:** Realistic duty for exchangers with a limited utility flow, and for exchangers operated in reverse.

- [ ] **📏 Nozzle Height per Tank Port**
  * **Concept:** Each tank port gets its own nozzle height, so a side or top nozzle sees a different static head than the bottom outlet.
  * **Today (2026-10-28):** tanks have 1 to 8 neutral ports (see Multiple Nozzles on Fluid Sources), all at the tank bottom.

- [ ] **🌡️ Temperature in Stagnant Sections**
  * **Concept:** Define the temperature of a section shut in at zero flow explicitly, as the pressure already is (see Undefined Pressure in Stagnant Branches).
  * **Today (2026-10-20):** ports without flow take the temperature of their nearest live neighbour or boundary; a physically defined value (e.g. ambient after heat loss, or the leak-path temperature) is open.

### 🧪 Validation

- [ ] **🔀 Cross-Solver Validation against EPANET**
  * **Concept:** Compare WalFlow with EPANET 2.2 on whole water networks, as a second level of validation next to the textbook cases (Jeppson, Crane, Cameron): agreement with an established solver on networks larger than any hand-solved example. One steady snapshot per network, no time series: tank levels and demands fixed at one time step, no leaks, no sensor noise. Reference results come from running EPANET (toolkit or WNTR) on the same network with the Darcy-Weisbach headloss option, not from Hazen-Williams results, which differ from Darcy-Weisbach by a few percent; the EPANET input and version are stored with the reference values.
  * **Candidates:** EPANET example networks Net 1 and Net 3 (92 junctions, 117 pipes, 2 pumps, 3 tanks, 2 reservoirs); one smaller network from the Zenodo water distribution network collection. A leak-free snapshot of BattLeDIM L-Town only if `WALFLOW_MAX_NODES` (500) is raised. The leak-detection datasets themselves (BattLeDIM, GraphLeak) are not used: leaks are pressure-dependent emitters, which WalFlow does not model (see Pressure-Dependent Demand), and their noise is added on purpose.
  * **Depends on:** Pipe Elevation (0.3.0), because every EPANET junction has an elevation, and Pump Curve from Datasheet Points (0.2.5), because EPANET pumps are given by curve points. A converter from the EPANET `.inp` file to a WalFlow drawing, as a test tool first (a user-facing import is a separate decision); EPANET minor losses map to per-pipe fittings ΣK.
  * **Tests:** a scenario test per network with flows and junction heads against the stored EPANET results (expected within 0.5 % with matching friction and convergence settings), as `test_literature_networks.py` does for Jeppson; differences explained in the README validation table.
  * **Engineering Value:** Confidence that WalFlow gives the same answer as the reference water network solver on realistic network sizes, which hand-solved cases cannot show.

### 🛟 Relief Devices

- [ ] 🔬 **Relief Device Capacity Sizing Investigation (PSVs & Rupture Discs)**
  * **Concept:** Detailed technical investigation into industry standard methodologies (e.g. API 520/526, ISO 4126, ASME Section VIII) for determining rated relief capacity ($Q_{\text{rated}}$), allowable overpressure accumulation (e.g., 10% for non-fire, 21% for fire case), and liquid vs. gas $C_v$ / coefficient of discharge ($K_d$) orifice sizing models across relief valves and burst diaphragms.
  * **Goal:** Determine standard formulas and reference pressure drops ($\Delta P_{\text{ref}}$) for assessing capacity utilization percentage ($Q_{\text{actual}} / Q_{\text{rated}}$) and overcapacity alerts for both incompressible liquids and compressible gases.
  * **Status (B1c, 2026-10-14):** liquid service done: rated flow = flow at full lift with the inlet at 110 % of set (gauge) against the actual outlet pressure, from the device's Cv / orifice. Gases, two-phase and fire-case accumulation remain open.

- [ ] **⚖️ Relief Valve Capacity Corrections (Balanced Bellows and API 520 Liquid Factors)**
  * **Concept:** Apply the capacity corrections a liquid relief valve gets in API 520 Part I: the balanced-bellows backpressure correction $K_w$, the liquid discharge coefficient $K_d$ and the viscosity correction $K_v$, and check the 3 % inlet pressure loss rule (API 520 Part II).
  * **Today (0.2.0):** PSVs have a valve type. A conventional valve opens at set pressure plus the superimposed backpressure above its design value (`design_superimposed_bp_barg`), and built-up backpressure while relieving reduces its lift; balanced bellows and pilot-operated valves open on inlet gauge pressure. Superimposed, built-up and total backpressure are reported with the 10 % (conventional) and 50 % (balanced) limits (`pressure_safety_valve.md`, `relief_device.md`). Not modelled: $K_w$, $K_d$, $K_v$ and the inlet loss rule.
  * **Open:** the correction curves and factors need a `standard-verification` check against API 520 before seeding.
  * **Engineering Value:** Capacity utilisation that matches an API 520 relief study for balanced valves into a pressurised header and for viscous liquids.

### 📊 Analytics & Telemetry

- [ ] **🖥️ Server Resource Telemetry & Performance Dashboard**:
  * **System Resource Monitoring**: Track CPU % consumed by matrix calculations (SciPy/NumPy), RAM usage per active simulation WebSocket, and average solver iteration time (ms) using `psutil`.
  * **Session & User Usage Stats**: Record active connected user count, duration of simulation runs, and historical simulation sessions in the database.
  * **Live Admin Performance Dashboard**: Build an integrated admin dashboard featuring live gauges and historical charts of server compute power and active simulation sessions.

### 🔐 Administration

- [ ] **🌐 Dedicated Standalone Admin Portal (`/admin`)**
  * **Concept:** Transition the Admin Hub from a modal dialog (`AdminHubModal`) to a full standalone subpage route (`http://localhost:5173/admin`).
  * **Functionality & Capabilities:**
    * Centralized administrative interface for managing users, server settings, database projects, and performance diagnostics.
    * Navigation bar **Admin Hub** button directs admins directly to the `/admin` subpage.
  * **Access Control & Security:**
    * Strict client-side and backend route protection—non-admin users attempting to access `/admin` are denied access and redirected.
