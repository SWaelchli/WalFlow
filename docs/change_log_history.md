# Changelog

All notable changes to the WälFlow project will be documented in this file.

---

## [0.2.4]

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

---

## [0.2.3]

### Features
- **Pump results chart**: the flow range follows the pump's rated flow, the curve stops at zero head, the pressure axis starts at 0 with round ticks, and the system curve is an estimate with static head (fitted to the solved slope at the operating point). New Pressure | Head toggle, "Flow (% of rated)" row, and warnings for reverse flow and operation past zero head.

### Fixes
- **Rupture disc**: bursts on the pressure difference across it (ISO 4126-2), so a disc into a pressurised outlet no longer bursts early; rated capacity at the burst differential + 10 %. The inspector labels the burst pressure as Δp, and the results show the inlet pressure at which the disc bursts and its backpressure.
- **Safety valve backpressure**: built-up backpressure now covers the flow of every device relieving into the same header, also valves that opened earlier (API 521), so the 10 % check of conventional valves no longer passes too easily.
- **Safety valve blowdown**: any blowdown from 0 to 100 % is used as entered (was capped at 50 %); a warning shows when it is outside the ISO 4126-1 range for liquids.
- **Air cooler rating**: new "Design Air Inlet Temp" input (API 661 site design dry bulb, default 20 °C); the rated duty refers to it instead of a fixed 20 °C. Older files keep 20 °C.
- **Relief opening order**: devices breached together open in the order of the inlet pressure at which they actually open (outlet + set for discs and conventional valves), not of their set pressure.
- **Shut-in sections around a closed relief device**: sections that only connect through a closed disc or conventional valve keep their leak-path pressure instead of being set to the device's opening pressure.
- **Static pressure in pipes without flow**: a dead branch reports one static pressure along its whole length (a laminar trickle keeps only its own friction drop); it no longer shows a step of a few Pa where it ends at a boundary, tank or second junction.
- **Check valves near cracking**: a seated check valve passes no flow at all (a small false flow could circulate in a ring, or shift a pipe's friction drop onto the valve); a valve passing a real trickle keeps the pipe losses of its branch.
- **Heat exchanger off-design duty**: UA follows the process flow through the tube-side film only (resistances in series), with a new "Tube-side Resistance Share" input (default 25 % air-cooled, 50 % water-cooled; also for older files). Replaces the fixed flow exponents 0.6 and 0.8, which overstated how much UA changes with flow; results at the rating point are unchanged.
- **Equipment docs**: the verification tables name the current tests again.
- **Canvas library**: upgraded from `reactflow` 11 to `@xyflow/react` 12 (supported on React 19). Drawings look and behave as before; older files open unchanged.
- **Third-party licences**: the build writes `third-party-licenses.txt` with the licence of every bundled component, linked from Help › About.
- **Security hardening**: the simulation WebSocket accepts browser connections only from the app's own domain (extra origins via `WALFLOW_ALLOWED_ORIGINS`); passwords are hashed with 600,000 PBKDF2 iterations, and existing passwords are upgraded at the next login (a login for an unknown username takes as long, so it does not reveal which names exist); renaming a project drawing needs it checked out; operating-case overrides accept only valid global settings.
- **Drawing info**: saving the title or description no longer shows "Another tab of yours saved changes" in the tab that saved it; a refused save says so and shows the saved text again.
- **Opening a drawing**: the drawing is always fitted to the window, also when its nodes keep changing size while it opens.
- **Frontend dependencies**: security updates for `follow-redirects`, `cross-spawn`, `zod` and `vitest`; `npm audit` reports no vulnerabilities.
- **Opening large drawings**: the page freezes about half as long while a large drawing opens (the fit on opening, the stale-result check and the data list do less work).
- **Results charts**: the operating point is always a vertex of the valve and pump curves (it could be dropped when two chart flows coincided); the valve's flow-over-Cv curve is exact for viscous fluids at small openings (it could miss the operating pressure drop at very small flows).

---

## [0.2.2]

### Features
- **Valve Results chart**: control valves and regulators get a two-view chart: ΔP – Flow (current and full-open curve, operating point, headroom to full open) and Flow – Cv (flow over Cv at the operating ΔP with the 20-80 % control range). New result rows: valve ΔP, max flow at full open, capacity used.
- **Regulator viscosity correction**: the pressure regulator now uses the IEC 60534-2-1 Reynolds number factor like the control valves, with valve style, F_L and F_d inputs. Results change only for viscous liquids or very low flow; older files load with the default style.

### Changes
- **Pressure unit labels**: absolute and gauge pressures now read "bar(a)" / "bar(g)" (was "bar a" / "bar g") across the app, messages and docs. Differential pressure stays "bar"; imperial labels stay psia / psig / psi.
- **Units in labels and headers**: units beside a label are now in square brackets, e.g. "Set Pressure [bar(g)]", "Flow [m³/h]", including the inspector's NPSH, temperature, length, power and ΔP fields.
- **Palette symbols use design tokens**: the Components pane symbols take their colours from the design tokens (strokes now match the canvas nodes).
- **Agent instructions made consistent**: skills, agent definitions and design docs agree on the gate, test naming, findings IDs, font tokens and the 1008 px editing width; the UX audit skill has WalFlow-specific rules; a test checks that paths named in instruction docs exist.

### Fixes
- **Reducer inspector crash**: selecting a reducer or expander with a connected line no longer crashes the app. The inspector used icons it did not import.
- **Lint guard**: ESLint now reports JSX components that are used without being imported (`react/jsx-no-undef`).

---

## [0.2.1]

### Security
- **Backend runs unprivileged**: the backend container now drops from root to an unprivileged user before starting the app, so the network-facing process is no longer root. `PUID`/`PGID` set the user; left out, it takes the data folder's non-root owner. It stops with a clear message if the database folder is not writable.
- **Pinned CI actions**: all GitHub Actions in the release workflow are pinned to commit SHAs, so a moved tag on a third-party action can no longer change what runs with registry-publish rights.

### Architecture & Refactoring
- **Deployment assets relocated**: moved Dockerfiles, entrypoints, and local Docker Compose into `deploy/` to keep the project root clean.
- **WebSocket router extraction**: separated the `/ws/simulate` endpoint from `main.py` into dedicated router `routers/ws_simulation.py`.
- **Project service layer**: extracted project role checks and permission helpers into `services/project_service.py`, so routers no longer share them with each other.
- **Simulation service layer**: moved the telemetry, KPI and result helpers into `services/simulation_service.py`, with one network build helper, so the WebSocket router no longer depends on the HTTP router.
- **Code hygiene**: eliminated dead scratch tests, obsolete React hooks, unused CSS rules, and unified equipment defaults.

### Features
- **Switch cases from the data list**: selecting a case header in the Cases, Relief or Measurements tab makes that case active.
- **Solve all cases in the data list**: the Cases, Relief and Measurements tabs have a Solve all cases button again.
- **Data list follows the selection**: selecting a pipe or piece of equipment scrolls the open Pipes or Equipment tab to its row.
- **Sensing pins on all 3-way TCV ports**: the 3-way TCV inspector offers a sensing pin on each of its three ports.
- **Sensing pin labels**: the sensing pin buttons read "Inlet" and "Outlet" ("Inlet 1", "Inlet 2" where there are two) instead of "INLET-0" and "OUTLET-0".

### Fixes
- **Local Docker build**: the documented `deploy/docker-compose.local.yml` command finds its build context again.
- **Collaboration errors**: a server fault while joining a diagram is logged in full and no longer reported as a sign-in problem.
- **Dev server**: `--reload` watches only `backend/`.
- **Accessibility**: the About button's name matches its visible text, menu shortcuts and status times meet AA contrast, settings headings no longer skip a level, and password fields carry autocomplete hints.
- **WebSocket start-up**: a socket still connecting is closed once it opens, which removes the browser's premature-close warning.
- **WebSocket replacement**: a socket being replaced after sign-in or sign-out can no longer mark the new connection as disconnected or deliver a late result.
- **Rejected diagrams**: a run whose diagram fails to parse now clears the previous model, so a later run cannot return results for the old diagram.
- **Active project in the menu bar**: the project name shows whenever a project is active, also without an open drawing, and opens the Project Manager when clicked.
- **Case comparison label**: "Total Pump Flow" is now "Sum of Pump Flows", because the value adds every pump and so counts pumps in series more than once.
- **Switching drawings**: opening a drawing can no longer be cancelled by a validation problem on the current canvas, which left the old canvas showing under the new drawing, so the next edit saved it over that drawing. Cloud saves now also wait until an opened drawing has landed on the canvas.
- **New drawings**: a drawing created in the Project Manager starts empty instead of copying the open canvas.
- **Project pipe classes after a reload**: restoring a drawing now reloads its project, so the allowed pipe classes and the custom dimensions setting apply again, and the next click can no longer overwrite the saved selection.
- **Project settings for members**: only project owners can edit project settings in the sidebar; other members see them read-only instead of getting an error when they try to save.
- **Pipe class labels**: a pipe whose class exists but is not allowed in the project now says "not allowed in this project" instead of "not in catalogue".
- **Project pipe rules while loading**: until a project's settings have loaded, new pipes cannot be connected and pipe classes cannot be changed, so a forbidden class cannot slip in. If loading fails, Retry in Settings › Project tries again without a page reload.

---

## [0.2.0]

### Upgrade notes (breaking changes)

- **Drawings**: The file format is 0.2. Drawings saved with 0.1.x (files, cloud and project drawings, local drafts) are refused with a message and are not converted; rebuild them or start from an example.
- **Removed components**: Mixer and splitter are replaced by the junction; pressure source and flow source are now pressure boundary and flow boundary.
- **Re-enter on rebuilt drawings**: Relief set and burst pressures are in gauge, centrifugal pumps are rated in head (m), and control valves pick a valve style.
- **Deployment**: The compose file requires `WALFLOW_SECRET_KEY` (see `.env.example`); everyone is logged out once. The backend is published on 127.0.0.1 only. Building the frontend needs Node 22.12 or newer. The web server now sends a Content-Security-Policy; a proxy or CDN in front that injects scripts (for example Cloudflare analytics) is blocked by it.

### Added

- **Neutral ports on boundaries**: Tank, pressure boundary and flow boundary (renamed from pressure source / flow source) have 1 to 8 neutral ports. The flow boundary supplies or draws a set flow, shared over its ports at common pressure, as an equal share or with its own flow per port; a draw has a minimum suction pressure and its pipes show positive flow. The port count sits below the name tag for all multi-port equipment. New flow boundary symbol (radial arrows, out for supply, in for draw); the tank liquid follows the rounded bottom. Older files are not converted.
- **Imperial / US Customary unit system**: Full bidirectional unit conversions across the entire application supporting standard engineering units (Pressure: `psi(a)` / `psi(d)`, Flow: `gpm`, Temperature: `°F`, Power: `HP`, Length: `ft`, Pipe Roughness & Diameter: `in`, Velocity: `ft/s`).
- **Global unit system selector**: Modern toggle switch in Sidebar Settings allowing seamless switching between Metric (SI) and Imperial (US Customary) unit systems, with persistence to localStorage and saved diagram files.
- **Pressure and flow sources** (`PressureSource` / `FlowSource`): Split the universal source into two separate components: a Constant Pressure Source (1 inlet + 1 outlet, solid concentric circle symbol) and a Constant Flow Source (1 outlet only, wave symbol), styled in dark theme colors.
- **Piping specifications and classes catalog (`/catalogue`)**: Replaced generic pipes with an industrial pipe classes architecture. Includes 4 standard built-in example specifications (`CS01`, `SS01`, `LT01`, `DX01`), size grids ($DN/NPS \to OD, WT, ID$), P-T ratings, and custom class CRUD management for `admin` and `pipe_manager` roles.
- **Direct inline pipe spec editing**: In-place inline page editing on the `/catalogue` page with live P-T rating point adjustments and dynamic internal diameter calculations, plus mini-dialog creation for new specifications.
- **Pipe class library import/export and seed management**: Full JSON library import and export for pipe class catalogs with duplicate conflict detection and optional example database seeding/deletion.
- **Project-level pipe specification management and search**: Real-time text search filter for project specifications, direct navigation to project settings via the sidebar gear (⚙️) icon, and project-level "Allow Manual / Custom Dimensions" Yes/No policy selector.
- **Manual pipe design parameters**: Dedicated "Inner Diameter" field with explicit Design Temperature and Design Pressure inputs for custom non-catalog pipes in the setup inspector.
- **Equinor TR2000 multi-spec batch importer**: Checkbox selection, Select All/Unselect All quick actions, solid sticky table header, live batch progress, and interactive duplicate conflict resolution dialog (Update, Import as Copy `(1)`, Skip, or Abort).
- **Reducer / expander fitting component** (`ReducerNode`): Added dedicated pipe transition fitting supporting both Concentric and Eccentric geometries, Crane TP 410 gradual contraction/diffuser form losses, Bernoulli dynamic pressure conversion, and analytical Jacobian derivatives.
- **Fitting standards and pipe schedules catalog** (`FittingStandard`): Implemented database model and REST API for ASME B16.9 factory-made wrought reducers (DN 20 to DN 600) and ASME B36.10M / B36.19M pipe schedules (STD, 40, 80, XS, 160).
- **Tabbed catalog interface** (`/catalogue`): Added subpage navigation tabs for Piping Specifications and Fitting Standards & Schedules with full catalog search, filtering, inline size editing, standard cloning, JSON library import/export, and default re-seeding.
- **Localized surface roughness**: Removed global canvas roughness; pipe friction factor is now calculated from localized roughness auto-mapped from material groups.
- **Pipe class and fitting library harmonization**: Full UI/UX harmonization between Piping Specifications and Fitting Standards tabs on `/catalogue` (elevated white cards, segmented pills, standardized top bar buttons, SVG icons, animated feedback toasts).
- **Control valve styles catalogue**: The `/pipes` page is now `/catalogue` with a third tab of control valve styles (IEC 60534-2-1 Table D.2 built in, manufacturer catalogues addable); the control valve inspectors pick a style or enter custom F_L / F_d. The example files use a fitting style for each control valve.
- **Frontend unit tests**: Vitest + jsdom + React Testing Library (`npm test`).
- **Pipe schedule presets for custom lines**: Integrated standard nominal size (DN15–DN600) and schedule (STD, 40, 80, XS, 160) quick-pick selectors with live outer diameter, wall thickness, inner diameter, and flow area previews in both inspector and DataList table.
- **Smart reducer auto-inheritance and mismatch detection**: Added 1-click auto-detection of connected pipe sizes and schedules on Reducer nodes, plus real-time mismatch warning alerts in the inspector and on canvas nodes.
- **Multi-standard support**: Seeded European DIN EN 10253-2 buttweld reducers alongside ASME B16.9 and mapped TR2000 specifications to their authorized default fitting standard.
- **Enhanced equipment categorization**: Reorganized sidebar into dedicated *Piping & Fittings* and *Distribution & Manifolds* sections.
- **AI agent skill** (`.agents/skills/pipe-classes`): Added dedicated skill documentation for AI pair programmers and LLM agents.
- **Catalog-driven reducer inspector**: Reducer sizes now come from the fitting standards catalog (incl. DIN EN 10253-2 and custom standards), follow the connected line's pipe class standard and wall thickness, and report missing data inline instead of guessing.
- **Fitting standard validation and restore**: Fitting standard create/update/import is validated (atomic import), deletion is blocked while pipe classes reference a standard, and admins can restore edited built-in standards to factory data.
- **Measurement taps and instruments**: An in-line Tap (zero ΔP, with a sensing pin) and rotatable ISA instrument bubbles (P, ΔP, Q, T, velocity, viscosity) with auto-tags, a pill shape for long tags, and LL/L/H/HH alarm indication. "Insert tap" on a pipe and "Add instrument" on a pin, a Measurements tab with per-case readings and editable limits, and warnings for unwired instruments. The API 614, Large Reference Network, Multi-PSV, Chilled Water and Thermal Management examples now carry instruments with alarm limits and upset cases that trip them. Signal lines stay attached to the pin of a rotated instrument.
- **DIN EN pipe dimensions**: New `DIN_EN_PIPE_SCHEDULES` standard (DIN EN 10220 normal / heavy wall and EN ISO 1127 stainless, DN15–DN600, same outside diameters as the DIN EN 10253-2 reducers). Reducers read their bores from the line's pipe class schedule standard (DIN EN reducers without a class use DIN EN), manual pipes get a dimension standard selector, and TR2000 classes with EN design codes are assigned DIN EN schedules.
- **Orifice calculation standard**: ISO 5167-2:2022 orifice pressure-drop calculation with a selectable calculation standard (Reader-Harris/Gallagher meter coefficient with §5.4 Formula (7) permanent pressure loss, plus the legacy `classic_cd` model), including a standard selector in the setup panel and a matching physics preview in the orifice detail panel.
- **Relief analysis**: Peak system pressure is now a solved steady state: pumps and sources are ramped until each relief device reaches its set pressure, replacing the old interpolation. The Peak view shows that state, the Relief Analysis Matrix shows per-device status, opening order, load and inlet pressures, and pumps/sources get a "Ramp during relief analysis" option.
- **PSV valve types and results**: Pressure safety valves get a valve type: conventional (opening shifts with backpressure, design superimposed backpressure input), balanced bellows, or pilot-operated (with an optional pilot sensing line to any sensing pin or tap). A new "Pop action – latching" mode stays open once popped. Statuses read Modulating (with lift %), Open, Cycling or Overcapacity. A cycling pop valve shows its average relief load and the inlet range reseat → set. Superimposed, built-up and total backpressure are reported with the 10 % (conventional) and 50 % (balanced) limits. The Multi-PSV example now shows pop vs. modulating behaviour and a pilot valve.
- **Max. discharge pressure**: PD pumps and flow sources get a "Max. Discharge Pressure" input (absolute, default 50 bar(a)), replacing the hidden 200 bar cap; above it the delivered flow drops (PD pump: internal relief to suction, flagged in the pump details).
- **PD pump drive type**: PD pumps get a drive type (fixed speed with motor-overload warning, or VFD power limit).
- **Enter key handler**: Global Enter key handler blurs numeric and text inputs on keypress, triggering validation and committing app updates.
- **Validation benchmark**: New example "Jeppson (1974) 7-Pipe Network" (Validation Benchmarks) with the published problems 2 (pump supply, = AFT Fathom Verification Case 63) and 3 (three reservoirs) as operating cases; a regression test holds WalFlow to the published flows, head losses and pressures. Second example "Jeppson (1974) 48-Pipe Network" (Ch. VI problem 3, two supplies, 28 demands) held to the published flows and friction losses.
- **Flow source withdrawal**: A negative set flow on a flow source draws that flow out of the network (a junction demand); the node shows it as a draw-off.
- **Junction**: One junction with 3 to 8 neutral ports replaces the mixer and splitter; a pipe connects to any port in either direction (tee, cross, header). The examples are converted; the Jeppson networks now show their four-pipe junctions as one node instead of chained tees.
- **Neutral ports**: Orifice, calibrated restriction, filter and measure point have two neutral ports (Port 1 / Port 2) instead of an inlet and outlet; pipes connect either way and the flow direction follows from the result. The solver treats each of these components as a link between two hidden port nodes, so every port has a solved pressure and can be sensed. Role ports (pumps, valves, relief devices) keep inlet / outlet; two outlets or two inlets cannot be joined. Older diagram files with these components no longer load; the examples are converted.
- **Pressure basis and flow unit**: Global settings choose bar a or bar g (psia / psig) for all pressures, offset by the site atmospheric pressure, and L/min or m³/h for flow; both are saved with the user. Pressure differences never get the offset, relief device set, burst and backpressure ratings stay in bar g, and each pressure instrument keeps its own basis. Gauge and absolute labels read "bar g" / "bar a" everywhere.
- **Browse examples**: The empty-canvas hint has a "Browse examples" button that opens the example drawings in the sidebar.

### Changed

- **Valve symbols and sizing standardization**: Standardized all valve symbols to a 60 × 60 px footprint with consistent 40 px port-to-port spans and matching body triangle sizing across all equipment (resizing the pressure safety valve from 70 × 70 px to 60 × 60 px and centering its palette icon). Removed the stray dashed impulse line on the pressure regulator and standardized actuator strokes. Centered the H (Hot, red) and C (Cold, blue) port indicators inside the 3-Way TCV body triangles with protective surface halos to prevent stroke collision.
- **Junction sidebar symbol**: Corrected junction port colors in the sidebar preview from legacy solid purple (`#7C3AED`) to hollow rings with `var(--color-port-neutral)` stroke, matching the canvas neutral port handles.
- **Frontend loading performance**: Example diagrams are dynamically code-split on demand (-18.7% main JS bundle size); eliminated artificial loading wait lockout and coordinated canvas loading state with initial simulation solve and DOM frame painting to eliminate UI freezes on large networks.
- **Source and instrument symbol size**: The flow and pressure source symbols are 60 px like the pumps and valves (were 70 px), and their circles and the instrument bubble have the same diameter as the pump circle; the Jeppson examples keep their layout.
- **Signal lines**: Sensing/signal lines draw as one static dashed line in muted slate instead of two overlaid yellow/orange animated dashes; saved files render the new style unchanged.
- **Unit in every field name**: Node and pipe data fields carry their unit (`level_m`, `temperature_k`, `set_pressure_pa`, `opening_pct`, pipe `length_m` / `diameter_m`, …). Old 0.2 pre-release files are not converted; the file format stays 0.2. The field list per component now lives in `backend/simulation/equipment/<type>.md`.
- **Equipment documentation**: Every component document in `backend/simulation/equipment/` follows one 7-section standard (equations as implemented, thermal balance, parameters, model limits, benchmarks from the tests), with a new shared `relief_device.md`.
- **Canvas labels**: The tag and readouts below every component are centred on its symbol, however long they are.
- **UI/UX consistency pass**: One SVG icon set (Phosphor) replaces all emoji; Inter is bundled and a 7-step type scale (`--fs-*`) and warning colour tokens replace raw sizes and hex values; orange is reserved for the main action per area; tabs and segmented controls use dark teal; sentence-case labels and one set of component names (Pipe, Control valve, Drawing, "DN 20").
- **Header**: File menu (New, Open, Save `Ctrl+S`, Save as, Import, Export), document name with save state, and the last run time in the status pill; operating cases are created only in the Operating cases tab.
- **Smaller fixes**: Easier pipe selection (wider hit area), Admin Hub with fixed height and neutral stats, readable catalogue names and units in column headers on Piping Classes, "In force" badges on solver settings, the unused damping factor hidden, wider Help, tooltips and labels on icon-only buttons.
- **Tank fluid**: Tanks always use the system fluid; a hidden per-tank `fluid_type` in old files is ignored.
- **Settings levels**: Drawing (in the `.wlf`), Project and Global settings. Solver settings can be set on each level and are applied in the order Drawing, Project, Global (one tick box per level); fluid and ambient stay with the drawing. The unit system is now a per-user display preference stored with the account.
- **UX**: Resizable and collapsible data panel, fit-view after loading, right-click menus, empty-canvas hint, "-" instead of fake zeros before a run, positive pressure drops, tank and atmospheric pressure units, readable auto names, round pump chart ticks, and darker text colours (orange CTA now uses dark text) for WCAG contrast.
- **Model checks and status**: The drawing is checked before each run. Errors (unknown component type, several pipes on one port, empty drawing) block the run; warnings (open ports, self-loops, isolated components, circuits without tank or source) do not. A navbar status chip (connected, signed out, running, converged, failed, out of date) opens a panel that lists the checks and the notes of the last run, with a Show button for each item. A second pipe on a port is refused: use a splitter or mixer.
- **Result banners**: Solver errors, non-physical results (vacuum, below vapour pressure, temperature out of range), unsettled control loops and unreadable values show as dismissible banners. A run without equations is reported as "Nothing to solve" instead of "converged".
- **Per-tab drafts**: Each browser tab keeps its own local draft, so two tabs no longer overwrite each other. A draft left by a closed tab or an earlier session is offered when a new tab opens.
- **Faster editing**: Dragging or selecting a component no longer re-sends the graph to the solver, re-saves the draft or rebuilds every component; the data table and heatmap range share one code path.
- **Faster solve**: Simulations run about a quarter faster with identical results (fluid properties are cached, port state is stored without validation overhead, and the converged residual is not evaluated twice). Junctions and in-line component ports pass their pressure through the solve without a component lookup, and a pipe reuses its friction factor when the Jacobian asks at the same state (about 8 % faster, identical results).
- **Solver**: Temperature and pressure transport follow the port a pipe is connected to; the Jacobian of valves, regulators and thermal valves is differentiated from the model itself. The unused global pipe roughness setting was removed (pipes use their pipe class or their own roughness).
- **Examples**: Chilled Water Loop, Multi-PSV Protection, Parallel Pumps and Pump Comparison use a splitter or mixer where two lines met at one tank port (a port takes one pipe), so they run again. The status chip shows "Not run yet" after loading a drawing instead of the previous drawing's result.
- **Golden results**: A backend test solves every case of every shipped example and compares it with stored results (`WALFLOW_UPDATE_GOLDEN=1` refreshes them); Vitest runs on Node 25+.
- **Housekeeping**: Pydantic v2 API throughout, a smaller main bundle with lazy dialogs, Node 22.12 or newer required, and the app version kept in a `constants` file on each side (`backend/constants.py`, `frontend/src/constants.js`).
- **Out-of-date results**: The data lists are no longer greyed out and the canvas banner is gone; the navbar chip shows the state.
- **Dialogs**: All native alert, confirm and prompt dialogs are replaced by toasts and in-app dialogs (focus stays inside and returns afterwards). New operating cases ask for a name.
- **Modal theme**: Login, Save As, New Drawing, Help & Shortcuts, Project Manager, Admin Setup and Admin Hub dialogs use the global light theme tokens and generic classes defined in `index.css`.
- **Help**: Rewritten for the current UI, with a new Model & Limits tab (steady state only, Darcy-Weisbach friction, fluid ranges, simplified valve viscosity correction). Help button in the navbar; `Shift + ?` opens it.
- **Pipe classes**: Explainer on the catalogue page (what the solver uses and what is informational only). The schedule dropdown lists only the schedules the catalogue has for the selected size.
- **Accessibility**: All dialogs have a dialog role, a title label, a focus trap and focus return; form labels are tied to their fields; clickable elements work with Enter and Space; visible focus rings; case and heatmap controls expose their state as text.
- **Shortcuts**: Shortcuts no longer act behind dialogs or block copying selected text. Welcome canvas and the large reference network are listed as examples; example notes say what to check.
- **DataList matrix**: The batch matrix table selects Piping Specifications rather than pipe schedules.
- **Orifice detail panel**: The chart uses dynamic X and Y axis scaling so it stays usable for small values. Its pressure-loss curve matches the solver by reporting the solver-effective connected-pipe diameter and calculation standard in simulation telemetry, so curve, beta ratio and operating point use the same geometry.
- **Loading overlay**: Modals close immediately and the canvas loading overlay shows during database fetches, so wave animations run smoothly while the network is idle. `FlowDropMark` nests its flow lines in the pulsating container and pauses SVG animations when hidden to save CPU.
- **Session drafts**: Local draft validation uses the dynamic `FILE_FORMAT_VERSION` constant instead of a hardcoded string.
- **Fluid properties and correlations**: Tabulated water, seawater and glycol properties, Walther oil viscosity, RVP-based fuel vapour pressure, fluid temperature ranges (unknown fluid ids are an error), NPSHa/NPSHr check with editable margin, filter reference viscosity, low-Re orifice Cd, Churchill pipe friction, ISO 5167 / heat exchanger / flow source limit warnings.
- **Pipe defaults**: New pipes default to DN50 STD; pipes from older files show as Manual with their matching size or custom inner diameter. Undo history resets on load, covers add/connect/delete/paste/rotate, and is blocked on read-only drawings, which also block delete, paste and rotate.
- **Centrifugal pumps**: Rated in head (m) with an efficiency input (pump only, excl. motor); a stopped pump acts as a flow resistance and a running pump resists reverse flow. Older files need the rated head entered once; examples are converted.
- **Pump power**: The pump power KPI uses actual shaft power.
- **Pressure regulators and back-pressure valves**: They settle on their setpoints (also PRV + BPR in series) regardless of settings or run history, close tight (lock-up) when nothing draws flow, and the solver reports unreachable setpoints, non-converged runs, impossible pressures (vacuum) and circuits without a tank or pressure source instead of showing a clean result.
- **Relief devices**: Set and burst pressure are entered in gauge (barg / psig) and open when the inlet gauge pressure reaches them (older files need the value re-entered; examples are converted). "Forced Open" now works, pop valves respect blowdown and report "cycling" when oversized, capacity % refers to the rated flow at 10 % overpressure, and the relief matrix re-solves with the newly chosen forced state.
- **Control valve sliders**: Sliders on the canvas respect the active operating case: in a non-base case the opening is stored as a case override (with the case badge) instead of silently changing the base case.
- **Data integrity**: Results are no longer saved in files, drafts or cloud saves (files shrink by up to 95 %; a loaded diagram is solved automatically) and are labelled "out of date" once the diagram changes; every load path (file, drop, example, cloud, project, draft) checks the file format and structure with one clear message, and a render error shows a recovery screen instead of a blank page. Inputs keep their exact values when you click through them, accept 0 where it is valid, and solver settings are range-checked; heat exchangers use their rated pressure drop (0.5 bar default, Chilled Water example flow drops 16 %), NaN results no longer drop the reply, and catalogue wall thicknesses (10S, DN400) are corrected.
- **Solver accuracy**: No more phantom flow in low-loss pipes (tolerance setting now takes effect), safe shared warm-start cache, Levenberg–Marquardt option solves all examples. API 682 example uses a centrifugal pump so both regulators work.
- **First administrator and web hardening**: Creating the first administrator can be protected with an optional setup token (`WALFLOW_ADMIN_SETUP_TOKEN`), and registering never grants admin rights. Opened drawings keep only known node and edge properties and safe style values. The web server sends security headers (CSP, HSTS, no framing), and the crash overlay shows error text as plain text.
- **Security and deployment**: The login rate limit can no longer be bypassed with a spoofed `X-Forwarded-For` (`WALFLOW_TRUSTED_PROXY_HOPS`); the compose file requires `WALFLOW_SECRET_KEY` (see `.env.example`; everyone is logged out once on upgrade), publishes the backend on 127.0.0.1 only and passes configurable limits; simulations (WebSocket and `/batch`) have a size limit, a solve timeout and a concurrency cap; anonymous users may simulate while collaboration needs a login and access to the diagram; the last administrator is protected, disabled users lose access immediately and `pipe_manager` can be assigned in the Admin Hub; edit locks are released when the tab closes, standalone-diagram locks are owner-only, a save is refused when the diagram changed elsewhere, and co-editors get one non-blocking banner instead of a reload prompt after every autosave.
- **Pipe class validation**: Pipe classes reject unknown fitting standard references, and pipe class library import keeps reducer / schedule standard codes.
- **Test suite and CI**: Backend tests restructured into `unit / scenarios / regression / api` layers with audit IDs as pytest markers and an isolated temporary database; GitHub Actions CI (backend tests, frontend lint, tests and build) that must pass before Docker images are published; it runs on release tags only.
- **Test strategy** (`walflow-qa` skill, replaces `TESTING.md`): Test pyramid with a bug-fix decision tree that favours properties and reference rows over new test functions; hypothesis property tests check every equipment model's contracts (zero flow, flow-direction loss, monotonicity, side-effect-free evaluation, pipe and pump derivatives) over generated parameters and fluids; `requirements-dev.txt` for test dependencies. Network property tests solve generated series-parallel networks and check mass and energy balance, pressure along the flow, dissipation heating, order independence and warm start. Redundant tests merged into parameter tables or deleted after a Cosmic Ray mutation run showed no coverage is lost; mutation testing documented in the skill (`backend/cosmic-ray.toml`). Frontend tests stay lean; every shipped `.wlf` file round-trips through export and the file check.
- **`/catalogue` toolbar**: Library actions (New, Import from TR2000, Import, Export, Restore defaults) moved from the top bar into the detail card next to Clone / Edit; New and Edit buttons are no longer orange.
- **Fitting standards editor**: Pipe schedule matrices are fully editable (DN, NPS, OD, wall thickness per schedule, add / remove sizes and schedule columns; ID = OD − 2·WT). Reducer rows fill NPS and OD from the DN and recalculate the cone angle. Name, description, standard group and reducer type are editable, values follow the unit system, and admins can edit built-in catalogs.
- **Fitting standard names**: The catalog shows the name; the code is shown as a small identifier and is derived from the name when cloning or creating a standard.
- **Equipment cleanup**: The unused `is_flow_boundary` solver flag is removed, and the PSV no longer accepts the old `rupture_disc` action mode (use `Pop action – latching`). Analytical pressure-drop derivatives that the solver never used are removed; it differentiates those components numerically, and pipes and pumps keep theirs.
- **Standards register**: The standards and literature cited by the equipment documents are collected in `docs/STANDARDS_REGISTER.md` with current editions and a status per claim (all unverified until checked against the source). Section 2 of each equipment document is a claim table, and the `standard-verification` skill describes how a supplied standard is checked.
- **Solver residual and Jacobian speed**: Pre-fetched invariant fluid properties per edge during inner iterations, vectorized mass balance products, paired Churchill friction factor and slope calculation, and eliminated duplicate pipe head loss in MCP evaluations, speeding up the residual objective by 19 % and Jacobian by 10 % with bit-identical results.
- **Solver speed**: Each hydraulic solve updates the fluid properties once instead of twice, which brings solve times on large networks back to their earlier level.
- **Mass balance at nodes**: Every node now conserves mass flow instead of volume flow, so the volume flow rises where fluid is heated or mixed hot (about 2.8 % for water heated from 10 to 80 °C) and falls where it is cooled. Every component's curve is evaluated at its inlet volume flow.
- **Solver topology tables**: The ports at both ends of every pipe are looked up once per solver and shared by the stagnant-section pressures and temperatures, the fluid-property passes and the mixing solve, instead of being rebuilt on every pass. Results are unchanged.
- **Total pressure at nodes**: The solver balances total pressure at nodes and reports static pressure at ports, so a junction between pipe sizes no longer gains kinetic energy and networks with a reducer in a loop reach a steady state. NPSHa includes the suction velocity head. A dead branch reads the static pressure of the line it tees off. Results shift slightly where pipe velocities differ at a junction.
- **Default valve size**: New control valves, remote control valves and pressure regulators start at Cv 50, a typical 2" globe valve, instead of Cv 0.05.

### Fixed

- **TCV flow balance and telemetry**: Fixed false flow imbalance warnings on 3-Way Temperature Control Valves caused by checking volumetric flow rather than physical mass conservation during thermal mixing. Serialized valve trim position and port openings, and aligned the Mixing Balance results panel with valve opening and flow split readouts.
- **Canvas usability**: Pasted components are offset and get the next free tag; a dropped component is centred on the cursor; equipment search finds tag abbreviations (PCV, TCV, PSV, PRV, FCV, NRV, HX); loading a drawing clears the selection so the inspector no longer shows the previous drawing.
- **Console and accessibility**: No WebSocket error logged on page load; inspector charts no longer warn about zero size; Pipe Network List fields have accessible labels and drawing-list buttons are no longer nested.
- **Cloud drawing lock and restore**: Opening a free cloud drawing (new, opened or restored after a reload) checks it out automatically; the read-only notice has a Check out button or names the user editing it. After a reload the local draft is only restored, with its notice, when it holds unsaved changes; if the cloud copy changed meanwhile, you choose between the cloud version and the local copy instead of the draft overwriting it. No re-upload after opening a drawing; the status reads "Saved to cloud HH:MM".
- **Cloud save safety**: An edit made just before opening another drawing is saved to its own drawing instead of lost; choosing "Load cloud version" after a reload no longer saves the local draft over it, and the discarded draft is not offered again; opening a drawing no longer saves it; an expected save conflict is no longer logged as an error.
- **One checked-out drawing per user**: Opening another drawing saves and checks in the previous one; the same drawing open in a second tab is read-only there. A lock is released after 30 minutes without activity, or 60 s after the connection drops (kept on reconnect), and expires 3 minutes after its last heartbeat instead of 15. The sidebar padlock no longer checks out unopened drawings, and a project drawing's content is saved only by the tab that checked it out. A tab whose lock lapsed (sleep, lost connection) takes the drawing back if it is still free, but never one you have since left for another drawing.
- **Lock status at a glance**: Drawing rows show an "Editing" badge for your drawing and a padlock with initials for someone else's, and the navbar shows "Editing" or who is editing since when; a drawing open in your other tab says so, and the badges refresh when you return to the window. The saved time, the restore and conflict dialogs and the selected folder row follow the drawing you open.
- **Connections to missing ports**: Opening, importing or pasting a drawing removes connections that point to a port the component does not have, and says how many were removed.
- **Results panel**: The case matrix shows "—" for cavitation and total relief flow of a case that has not been run. The CSV export quotes values that contain commas, quotes or line breaks, keeps special characters such as ° and ³ intact in Excel (UTF-8 BOM), stops text from running as a formula and names the case in the file name. The canvas case manager can add a case, and clicking a tab of the collapsed data panel opens it.
- **Flow precision**: Flows below 10 show 2 decimals, so small flows no longer look unbalanced across a component.
- **Unknown component types**: The backend rejects a component of unknown type (e.g. the removed mixer and splitter) with an input error naming it, instead of failing the solve with an internal error.
- **Pipes with reverse flow**: Friction uses the density and viscosity of the end the flow enters by, not the drawn inlet, so a heated viscous line gives the same result whichever way it is drawn.
- **Components with reverse flow**: Valves, regulators and other components evaluate their pressure drop with the fluid of the port the flow enters by, not always the inlet.
- **Pressure controllers with temperature-dependent fluids**: The extra solves that measure a controller's sensitivity hold the fluid properties fixed instead of recalculating them, so systems with controllers and a TCV settle in fewer iterations (shipped examples about 17 % faster overall) and a TCV ends closer to its setpoint (results change by up to 0.2 %).
- **Control valve viscosity correction (IEC 60534-2-1)**: The linear control valve, remote control valve and three-way TCV use the Annex A Reynolds number factor, sized from the connected pipe, so viscous low-flow cases give the laminar pressure drop (previously up to two orders of magnitude too low).
- **3-way TCV control loop**: The mix ratio no longer cycles when the outlet temperature responds steeply (e.g. viscous laminar paths), and a TCV that misses its setpoint is reported as not settled instead of converged.
- **Orifice losses (ISO 5167-2)**: The orifice's Reynolds validity limit above β 0.56 is 16 000·β² instead of 16 000. The calibrated restriction, check valve orifice, reduced-bore rupture disc and classic orifice model use the permanent loss of ISO Formula (7) instead of 1 − β² (results change by up to 2.5 %).
- **Heat exchanger**: Reverse flow now cools the stream that actually enters. The rated pressure drop is reproduced in the system fluid at the design inlet temperature (previously only for water), and the rated UA no longer drifts with the operating temperature.
- **Mixer with reverse flow**: An inlet that carries flow back into its pipe reports density and viscosity at the mixed temperature (previously the default 1000 kg/m³ and a stale viscosity).
- **3-way TCV mixing**: The mixed outlet temperature follows the enthalpy balance with temperature-dependent heat capacity, like the mixer (up to about 0.9 K warmer in oil).
- **Pump heat**: Shaft power and waste heat use the entered efficiency down to 1 % (previously clamped at 5 % and 10 %). A pump driven by the fluid (braking) turns its whole pressure drop into heat, like a throttle. A running pump with reverse flow still draws shaft power.
- **Check valve with orifice**: Above cracking, seat and orifice now share one pressure drop, and the seat gets the viscosity correction of the plain check valve. A section shut in behind it takes the pressure of the other side, since the orifice always connects both.
- **Calibrated restriction**: Calibrates with the connected pipe bore and the system fluid from the first solver iteration, and only again after a change. A calibration temperature of 0 °C is kept instead of becoming 45 °C; an invalid calibration point (no flow, no pressure drop) is reported as an input error.
- **Linear control valve**: An opening below 0.1 % now closes the valve, like 0 %, instead of acting as 0.1 %.
- **Check valves**: The cracking pressure is labelled `Cracking ΔP` in bar (psi), as a pressure difference, not barg (psig).
- **Tank**: A new tank starts at 1 m level, the same default the backend uses for files without a level.
- **Pipe and reducer friction**: A pipe roughness of 0 is now a smooth wall instead of 0.045 mm. The reducer uses the same Churchill friction factor as the pipe, with a consistent derivative.
- **Splitter mixing**: When the inlet and one outlet both feed a splitter, the remaining outlet now carries the energy-balanced mixed temperature instead of the inlet temperature.
- **Pressure in stagnant branches**: A section shut in by a stopped PD pump, a closed check valve or a closed relief device now takes the pressure of its leak path (usually the pump suction) instead of a value that changed with the solver method, and is flagged `stagnant` in the telemetry.
- **3-way TCV loop**: The thermal valve now settles within 0.01 K of its setpoint, or exactly at its end stop, independent of the start and in fewer iterations; the unused damping factor setting is removed (older files are still accepted).
- **Custom reducer length in imperial units**: A transition length entered in inches is stored correctly (it was converted a second time as feet); the inspector shows the length the solver uses, and empty or zero reducer dimensions are rejected.
- **Inspector defaults match the solver**: A 0 m pipe is shown as 0 m (not 25 m) and a tank without a level as 1 m (not 0 m). Reducer roughness of 0 mm is kept as smooth instead of falling back to 0.045 mm, and negative reducer roughness is rejected.
- **Batch solve URL**: The batch solve matrix no longer uses a hardcoded `localhost` backend URL; it uses the relative `/api/simulation/batch` endpoint, fixing the CORS / `ERR_FAILED` error behind a reverse proxy (e.g. Cloudflare).
- **Canvas loading race**: Fixed loading overlay race conditions on synchronous example diagrams (e.g. API 614) by deferring heavy state updates to the next event loop tick. The overlay now sets `pointerEvents` correctly to block clicks during loads.
- **TR2000 client**: Response parsing unwraps dictionary envelopes (`getPlant`, `getPCS`, `getPipeSize`, `getTempPressure`), restoring live plant querying, spec search and specification synchronization.
- **TR2000 mapping**: Design-code mapping to DIN EN reducers matches whole words only; reducer nodes with null geometry no longer crash the graph parser.
- **Project specification filter**: Re-enabling all specifications now clears the restriction in the database, and the active project context takes effect immediately on the canvas edge inspector and DataList matrix table.
- **Page refresh**: Fixed canvas state recovery loss and database synchronization detachment on refresh, and the development-only empty canvas caused by React StrictMode clearing the hydration timeout.
- **Pressure source**: `PressureSource` now initializes the Dirichlet pressure boundary correctly.
- **Flow source solving**: Dead-end leaf pruning and DFS reachability handle `FlowSource` boundary nodes, and pressure drop and mass-balance constraints work for 2-port inline nodes (such as flow sources and pumps) with unconnected inlet ports.
- **Warm-start cache**: Lookup collisions are avoided by including active node pressure-boundary states in the topology key.
- **Reducer losses**: Crane TP 410 gradual-contraction angle ranges were swapped, overstating losses by about 57 % for standard reducers; the reducer Jacobian sign under static pressure recovery is also fixed.
- **Imperial and input handling**: Imperial pipe sizes were stored 39× too small; fixed misaligned DataList columns (added sortable Name column), numeric inputs reformatting while typing (now commit on blur/Enter, Esc reverts), cloud-load cancel leaving the wrong diagram active, and examples/files loaded over an open cloud drawing overwriting it.
- **PD pump flow**: PD pumps no longer pass unlimited flow when fed from a pressurised header.
- **Throttling heat**: Fixed throttling heat missing in valves, check valves and relief devices, TCV pressure drop using water viscosity, and inconsistent results when the control loop hits its iteration limit; physics tests now assert against independent references.
- **Simulation engine error**: Diagrams with a PD pump (e.g. Multi-PSV Protection example) failed because pump warning flags broke the result payload.
- **Orifice in reverse flow**: Used default water density/viscosity for its pressure drop and throttling heat instead of the actual fluid's.
- **Simulation correctness**: Heat exchanger pressure drop now reverses with flow direction; relief analysis always restores user-set device states if a solve fails; empty or non-positive pipe and heat exchanger inputs now give readable input errors instead of generic failures.
- **Access control and data integrity**: Removed project members can no longer delete diagrams; check-in requires diagram access and only announces a lock release when one was held; deleting projects or users with invitations works, and deleting a user hands their shared project diagrams to a project owner; invitation passwords are no longer trimmed and expiry is bounded; the admin user list shows the creation date; a deleted user's token now returns 401.
- **Library imports and TR2000**: Pipe class and fitting standard imports no longer fail on repeated codes or malformed entries in one file; TR2000 requests validate the PCS code and revision, verify TLS certificates by default (`TR2000_VERIFY_TLS=false` to disable behind a re-signing proxy), and no longer expose upstream error text.
- **Performance and locking**: Property propagation in the solver scales linearly with diagram size, diagram lists no longer load the diagram contents, and Redis edit-lock acquisition is atomic.
- **Example pipe specs**: The Nominal size selector and dimension summary were missing on pipes of the example drawings because the examples referenced the piping spec by code (`CS01`) while the catalogue matches by id. Pipe specs now resolve by id or code, the examples use the catalogue ids, specs missing from the catalogue show the stored dimensions with a notice, and the DN label is the same before and after a spec change.
- **Pipe schedule catalogs**: ASME B36.19M stainless schedules (5S/10S/40S/80S) are now their own catalog; the B36.10M catalog gains Sch 10/20/30/60 and drops the B36.19M label. Catalog data lives only in the database (seeded on first start; Restore Defaults adds missing catalogs and lets admins reset edited built-ins); the frontend copies are removed.
- **Pipe classes reference the catalog**: A class selects one or more pipe dimension catalogs and reducer catalogs. Size rows store catalog + DN + schedule and read OD/WT from the catalog, so catalog edits reach every class using them; a catalog size in use cannot be removed. Sizes no catalog lists are marked as custom rows. Existing classes are converted on startup.
- **Pipe class integrity**: Size rows are checked (duplicate DN, catalog selected for the class, DN and schedule listed) and P-T curves against the design temperatures; deleting a class removes it from project allow-lists; example classes are seeded only on a fresh install and both seed paths create identical classes.
- **Pipe class editor**: The schedule list offers only the class's catalogs, grouped by catalog, with the same names as the catalog view (e.g. Sch 10S, STD); OD/WT come from the catalog; default corrosion allowance and design temperatures are editable; negative P-T temperatures can be typed; values follow the unit system.
- **Reducers on pipe class lines**: Reducer standards are limited to the class's reducer catalogs, and each end reads its wall from the catalog of the class size.
- **TR2000 sync**: Revision date is stored, NPS above 4" map to DN = 25 × NPS, unreadable sizes are skipped, material roughness matches whole words, and sizes matching a catalog become references (others custom rows).
- **Naming**: "Pipe specification" / "Piping spec" is now "Pipe class" throughout the app; project allow-lists that store class codes show and toggle correctly in the sidebar.
- **Expander next to a tank or pressure source**: Tanks and pressure sources now hold fluid at rest, so a pipe leaving one takes the entry velocity head and a short source → expander → tank line solves.
- **Parallel control valves on one sensing point**: Valves holding the same point with the same setpoint share one opening; with different setpoints the highest PRV (lowest BPR) regulates and the others close, instead of an arbitrary split or no convergence.
- **Detail chart axes**: The valve, filter and orifice detail charts show numbers on the pressure axis (the unit had pushed them out of view), a round flow axis end instead of a long decimal, and each unit once as an axis title.
- **Valve detail chart curves**: The control valve, remote control valve and regulator charts draw the pressure drop the solver uses (with the Reynolds number factor and the valve style), sent with the results, so the curves pass through the operating point and differ between trims.
- **Reported pressures match the reported fluid properties**: The solver ends on a hydraulic solve with the final densities and viscosities, so viscous pipes no longer show a small pressure rise and pressure controllers are judged on the reported pressures. Orifices and calibrated restrictions report outlet density and viscosity at the warmed outlet temperature.
- **Temperature of dead legs**: Ports without flow (behind a closed check valve, removed dead legs) take the temperature of their nearest live neighbour or boundary instead of the 20 °C default, so a repeated (warm-started) run reports the same temperatures as the first.
- **Property loop near a flow reversal**: When a branch close to zero flow makes the flow solve and the temperature update cycle, the solver now damps the flows it propagates temperatures with until both agree, instead of stopping after 100 iterations with flows and temperatures from different states.
- **Temperatures in loops of junctions**: Junction mixing is solved for all nodes at once, so a recirculation loop with a small through-flow reaches the temperature of its supply instead of stopping near the 20 °C start value. A pump-driven loop with a small through-flow now heats up to its energy balance instead of stopping early because each property pass changed little. Flows below the solver's noise level (1e-9 m³/s) no longer shift a junction's mixed temperature.
- **Pressures behind a stiff micro-flow component**: A nearly closed valve passing ~1e-8 m³/s no longer shifts a few Pa of its drop into the next pipe's reported drop; component drops are reported at the flow the solve used.
- **Fitting standards edits**: Changing a reducer DN no longer leaves a stale OD and cone angle; saved schedule IDs and cone angles are recalculated by the server; unsaved fitting edits are no longer lost silently when switching tabs; the pipe class tab picks up catalog edits without a reload.
- **Failed runs**: A failed solve shows a short message by cause (a component outside its valid range, or no convergence) that names the component; "Show" selects it, "Details" shows the raw solver text, and the readouts of that case are cleared instead of showing the previous run.
- **Pressure regulator lock-up**: A locked-up regulator with flow pushed back through its outlet no longer breaks the temperature update ("math domain error"); the run now ends with the regulator closed.
- **Detail chart curves and operating points**: Orifice, filter and pump detail charts now draw the curves sent by the solver (matching control valves) and align total vs. static pressures across unequal pipe sizes and reverse flow, so the operating point always sits on the curve (with a cross legend marker).
- **Tank liquid orientation**: The liquid fill in the tank symbol now always settles at the bottom of the vessel across all rotations (0°, 90°, 180°, 270°), matching gravity and preventing liquid from appearing on the sides or hanging from the top.
- **Status bar units slot**: Shows temperature engineering units (`°C` in metric, `°F` in imperial) alongside pressure basis and flow unit in the status bar footer slot.

## [0.1.5]

- Added the Calibrated Restriction component to represent bearings, clearances, and custom restrictors calibrated from baseline flow, temperature, and inlet/outlet pressures. Supports user-selectable Orifice, Laminar, and Quadratic simulation models with tooltip documentation.
- Implemented Newton solver stability fixes (smooth Fischer-Burmeister complementarity equations) for Safety Valves and Rupture Discs to eliminate step-change discontinuities during iterations.
- Resolved temperature locking in flow mixers and pass-through nodes to correctly propagate startup temperatures during warm starts.
- Redeveloped the Heat Exchanger (Cooler) to support Water Cooled and Air Cooled types.
- Implemented three design rating methods for the cooler: Specify Rated Duty, Specify Design Temperatures (utilizing exact e-NTU mathematical inversion), and Specify Heat Transfer Coefficient (UA).
- Updated the Property Editor UI for the Cooler to support dynamic conditional rendering of fields and intuitive rated pressure drop input specification.
- Updated WälFlow UI pressure unit designations to explicitly show bar(a) (absolute pressure) and bar(d) (differential pressure) across the property editor, details panels, canvas node indicators, data list tabs, and exported reports.
- Upgraded the generic node and pipe detail panels to show a compact engineering table with dynamic flow path visualization, Inlet/Outlet pressures, fluid velocities, Reynolds numbers, and pressure gradient in mbar(d)/m.
- Implemented UI/UX modernization including a centralized custom SVG IconLibrary, index.css design tokens, a unified tabbed right-hand InspectorPanel, and horizontal layout positioning to prevent canvas compression.
- Polished the Navbar and Sidebar to replace emojis with vector icons, migrated inline styling to standard CSS classes, and cleaned up JavaScript mouse hover event listeners.
- Audited accessibility, verified focus outline states, and added full keyboard event and role support to collapsible panels.
- Refactored system modals (Admin Setup, Login, Project Manager, Help & Info, and Admin Hub) and canvas overlays (Case Manager and Heatmap Legend) to replace structural emojis with custom SVG icons, map all style parameters to design system CSS variables, and eliminate custom JavaScript hover handlers.
- Renamed the setup and results inspector sub-components to SetupPanel and ResultsPanel, refactored all 9 system detail panels and data tables to follow standard layout and typography sizes, and patched a runtime ReferenceError crash on the operating case matrix table.
- Realigned canvas nodes, handles, sensing pins, and pipe/signal edges to inherit unified styling color tokens, eliminated hardcoded visual hex colors, replaced annotations pushpin emoji with clean vector SVG representation, and eliminated duplicate selection border outlines by removing custom wrappers in favor of ReactFlow standards.
- Removed the legacy HYBR (Powell Hybrid) solver, kept LM (Least-Squares) as a secondary solver option, and configured LM as the automatic fallback for the Sparse Newton solver.
- Refined the solver telemetry to propagate pressures bidirectionally through pruned dead-end branches under zero flow, correctly isolating closed pressure safety valve and rupture disc seats and ensuring a zero pressure drop profile in return headers.
- Fixed Three-Way Temperature Control Valve (TCV) hot-side bias under temperature inversion to always respect physical control direction (opening the hot port when outlet temperature is below setpoint).

## [0.1.4]

- **Major Solver Performance & Stability Upgrade**: Introduced a custom sparse Newton-Raphson solver yielding up to **$22\times$ faster** execution on large networks (~100ms) and **$9\times$ faster** batch matrix solves.
- Added analytical sparse Jacobian calculations across all equipment model equations.
- Implemented warm-start cache caching converged state vectors to speed up operating case and slider adjustments.
- Added "Sparse Newton" option to frontend settings side panel and set it as the default solver.
- Optimized 3-Way TCV control updates with pressure correction and unreachable setpoint checks to eliminate oscillations.
- Implemented control settled early-exit checks to speed up convergence on saturated control networks.
- Corrected analytical derivatives of filter, orifice, and heat exchanger pressure drops in transitional/laminar regimes.
- Implemented smooth transition blending between laminar and turbulent pipe friction factor regimes to avoid discontinuities.
- Damped control valve outer loop relaxation factors to stabilize convergence on highly viscous systems.

## [0.1.3]
- Fixed vertical panel overlap between Scenario & Case Manager and Property Editor overlays on the right side of the canvas
- Implemented autoScale-aware dynamic top spacing with smooth CSS transitions for all right-hand panel overlays
- Added support for dynamic maxHeight boundaries and vertical scroll bar on Property Editor when pushed down
- Aligned Scenario & Case Manager design layout, typography, and close button with Heatmap Legend
- Compacted Scenario & Case Manager components and moved relief case explanations to tooltips
- Fixed unresponsive Run Simulation button by defaulting secure cookies to false in local development, enabling guest/unauthenticated simulations when running locally, and adding automatic frontend WebSocket reconnection upon login and connection drops
- Blocked backend application startup in production environments if `WALFLOW_SECRET_KEY` is not configured, and replaced the hardcoded secret fallback with an auto-generated random key in development environments (SEC-01)
- Enforced WebSocket simulation authentication requirement by default (`WALFLOW_REQUIRE_WS_AUTH=true`) across all environments to prevent unauthorized compute usage, while still allowing explicit disablement (SEC-02)
- Refactored `useWebSocketSimulation.js` to store active cases, telemetry modes, and callbacks in React refs, eliminating WebSocket connection churn and redundant reconnects when switching cases or toggling telemetry views

## [0.1.2]

- Fixed pipe selection and deletion conflict by migrating ReactFlow edge IDs to unique random UUIDs.
- Implemented dynamic label scanning to assign sequential human-readable labels to newly created and duplicated pipes.
- Implemented case variable base-value equivalence check to automatically clear overrides when matching base case values.
- Implemented automatic version upgrade to current APP_VERSION for cloud diagrams upon opening.
- Added support for fully closed (0%) linear control valves in the UI and implemented a stiff linear resistance model in the backend physics simulation to block flow completely.

## [0.1.1]

### 🛡️ Quality, Stability, Performance & Security
- **Core Physics & Solver Stability**: Segregated fluid properties calculation into an outer loop of the static solver, achieving up to 21x faster convergence; resolved mixing valve direction lockups and popping safety valve hysteresis.
- **Dynamic Port Feedback**: Integrated thermodynamic feedback loops to dynamically recalculate local density and viscosity across all equipment nodes.
- **WebSocket & Auth Hardening**: Isolated multi-connection simulation state by removing globals, and implemented JWT validation checks on WebSocket connections.
- **WebSocket Dev Proxy Fix**: Added a `/ws` proxy rule with WebSocket support enabled (`ws: true`) to the Vite configuration, and updated the frontend WebSocket handler to use relative hosts. This ensures authentication cookies are automatically and securely forwarded to the backend during local development, resolving an issue where the solver would fail to update due to connection rejections.
- **KPI Stats Mapping**: Restored correct mapping of solver iterations and residual values in the simulation KPI payload.
- **UI Performance Optimization**: Hoisted case scaling computations to eliminate $O(N^2)$ render scans, and optimized ReactFlow node drag/select handlers to remove drag latency.

### 🎛️ Scenario & Case Manager
- Implemented **Scenario & Case Manager** floating overlay component (`CaseManager.jsx`) on the canvas:
  - Unified controls for active Operating Case and Relief Case View (vertical segmented cards) with Title Case capitalization.
  - Renamed the active case views to match the Datalist nomenclature: `Relieved system pressure (bara)`, `Peak system pressure (bara)`, and `Unmitigated peak pressure (bara)`.
  - Added visibility toggle button (💼) inside the ReactFlow control panel and `Hide/Show Case Manager` buttons in the DataList tab headers (Operating Cases and Relief tabs).
  - Restructured absolute positioning: the Heatmap Legend remains at `top: 16px` (on top of the stack), while the Case Manager dynamically offsets below it (`top: 190px`) if the Heatmap is active, or sits at `top: 16px` if inactive.
  - Removed the `"Relief Active"` bubble, baseline descriptions, and overrides count text for a cleaner look.
  - Added a close (x) button in the top-right corner of the Case Manager panel to easily dismiss it.
  - Set the default initial state of the Case Manager visibility to hidden (`false`) on app load and refresh.
- Added **Peak System Pressure Telemetry & Heatmap Auto-Scaling**:
  - Implemented automatic telemetry interpolation (`case_resolver.js`) for the new `Peak system pressure (bara)` canvas view.
  - Scales unmitigated node and edge pressures down to the cracking threshold of the first popped relief device, reflecting the peak system state on canvas values.
  - Bound the active `telemetryMode` to heatmap auto-scaling bounds calculations (`App.jsx`), ensuring the canvas heatmap scaling dynamically adjusts when switching between different relief views.
  - Added robust fallback calculations (`getMaxPressure`) to extract peak and unmitigated bounds directly from the telemetry dataset if the KPIs block is unpopulated, along with console debug logs to trace the scaling factor $S$.
- Cleaned up Data Panel (`DataList.jsx`):
  - Renamed the `"Relief & Contingency"` tab to `"Relief Analysis Matrix"`.
  - Removed the `"Relief Operating Statuses"` row from the table body.
  - Removed old case view toggles in the header toolbar, directing the user to the floating overlay panel.
  - Integrated dynamic background highlighting in the Relief contingency table rows to reflect the active telemetry mode.
  - Added active operating case `⚡ Switch` buttons to the Relief Analysis Matrix table headers.
  - Renamed the `➕ Duplicate Case` button to `➕ New Case` and moved the `▶ Batch Solve Matrix` button to the very right of the Operating Cases header toolbar.
  - Removed the redundant floating Case Manager guide text from the Relief tab header.

### 💾 State Management & Persistence
- Implemented **Dual-Mode Session Persistence & Cloud Auto-Sync** (`useAutoSaveSession.js`):
  - **Unlinked Scratchpad Draft Mode**: Canvas state, viewport framing, fluid settings, and operating cases automatically save to browser `localStorage` (debounced 1000ms + `beforeunload`), seamlessly recovering progress on page refresh.
  - **Active Cloud Project Auto-Sync Mode**: Loading or saving a project in `ProjectManagerModal` links it as the `activeProject`, automatically syncing edits to the FastAPI backend database (`PUT /api/diagrams/{id}`).
- Consolidated status pill and Cloud Projects button into a **Unified Cloud & Auto-Save Control Component** in the top Navbar (`Navbar.jsx`), saving horizontal navbar space and providing clear live status indicators (`🟢 Cloud: Title`, `🟠 Saving...`, `🟢 Saved to browser`, `⚠️ Sync Error`).
- Added active project status card in `ProjectManagerModal` with **Detach Cloud Sync** button for unlinking projects.
- Added **`Ctrl + S` Keyboard Shortcut** (`useKeyboardShortcuts.js`) intercepting browser page save prompts to execute instant manual workspace saves, listed in `HelpInfoModal.jsx`.
- Added **Safe Diagram Loading Guard** (`handleLoadDiagramWithCheck`) that prompts confirmation and automatically detaches cloud sync before loading example templates or imported `.wlf` files to prevent overwriting cloud database projects.
- Added session restoration toast notification on boot when a saved draft is hydrated.
- Fixed **Cloud Project `.wlf` File Export Bug** in `ProjectManagerModal.jsx`: fetched full diagram detail payload before creating download blob so exported `.wlf` files contain valid PFD JSON structure instead of `undefined`.

---

### ⚡ Operating Case Manager (Multi-Case Scenario Engine)
- Added **Operating Case Manager** allowing users to create, manage, and compare multiple operating cases (scenarios) on a single hydraulic diagram.
- Implemented **Property Classification Matrix**: separates fixed **Global Hardware Specs** (`🌐 Global`) from dynamic **Case Variables** (`⚡ Case Variable`).
- Added **Case Switcher Bar** in top Navbar with active case selector, `+ New Case` (duplicate active case), rename, and delete controls.
- Added Property Inspector badging (`🌐 Global` / `⚡ Case Variable`), `● Overridden` indicators, and `↺ Reset to Base` buttons across **all** component types (Filters, Pumps, Valves, Heat Exchangers, Regulators, Orifices).
- Added canvas node visual indicators (orange `⚡` lightning SVG badge) for equipment containing active operating case overrides.
- Fixed missing `Optional` import in `backend/simulation/graph_parser.py` causing backend container startup crash.
- Added **Operating Cases Matrix** tab in bottom Data Panel (`DataList.jsx`) with side-by-side KPI comparison matrix, relative delta metrics (`+18.2 bar (+25%)`), and cavitation risk highlights.
- Configured Batch Solver to execute strictly on-demand via the `▶ Batch Solve Matrix` button.
- Configured single-case simulation runs (via top `Run Simulation` button) to immediately update that active case's KPIs in the matrix and auto-recalculate differential delta metrics across all other cases when `Base Case` is run.
- Fixed `Case 1` as the immutable baseline operating case (`Case 1 (Base)`), with newly duplicated cases defaulting to sequential names (`Case 2`, `Case 3`, etc.).
- Renamed matrix first column header to **`Performance Metric`** with fixed `200px` width and single-line `whiteSpace: nowrap` formatting, permanently locking all row heights at 36px.
- Added inline case renaming in the Data Panel matrix table with dynamic input width sizing and single horizontal line layout.
- Added HTML5 drag-and-drop column reordering (`⋮⋮`) and red trash icon delete controls (`🗑️`) to non-base case headers in the Data Panel matrix.
- Removed outer table margins in the Operating Cases Matrix tab for flush alignment with Data Panel borders, matching standard data tables.
- Implemented full-height top-to-bottom vertical column drop line insertion indicator (`borderLeft: 3px solid #FA8507`) across all header and data cells for in-between column reordering.
- Removed lightning icon from the Data Panel tab button label (`Operating Cases Matrix`).
- Streamlined the top Navbar case section to feature exclusively the Case Switcher Dropdown and `+ New Case` button.
- Implemented backend REST endpoint (`POST /api/simulation/batch`) and `GraphParser` case override resolution engine.

### 🔩 Equipment & Simulation
- Fixed **Linear Regulator Position Display Bug**: Updated `LinearRegulatorNode.jsx` and `ValveDetails.jsx` to correctly extract the valve opening percentage from simulated `telemetry.opening_pct` rather than falling back to the default `node.data.opening` (which rendered as 100% on the canvas).
- Added active/inactive status as a case variable to pumps and coolers:
  - Centrifugal pumps when inactive produce 0 pressure boost but allow flow.
  - Volumetric (positive displacement) pumps when inactive block flow using a high-resistance model.
  - Heat Exchangers (coolers) when inactive bypass heat transfer calculations (inlet temperature propagates directly to outlet).
  - Added "Operating Status" select dropdown to Property Editor.
  - Added a red `OFF` badge to inactive nodes on the canvas.
- Fixed **Relief & Contingency Matrix Overrides**: Changing relief modes (`Auto`, `Forced Closed`, `Forced Open`) for any case in the matrix now correctly updates target case overrides and immediately triggers batch re-simulation across all cases.
- Fixed **Unmitigated Peak Pressure** calculation in Data Panel Relief & Contingency tab to resolve peak pressure from unmitigated node telemetry, and updated telemetry mode toggle buttons to `🟢 Normal Relief (Mitigated)` and `🔴 All Relief Devices Closed (Unmitigated)`.
- Added **Pressure Safety Relief Valve (`PSV` / `PRV`) & Emergency Relief Analysis**:
  - Implemented `PressureSafetyValve` equipment supporting **Pop Action** (snap-open with blowdown reset), **Modulating** (proportional lift), and **Rupture Disc** (burst diaphragm) relief modes.
  - Implemented **Dual-Pass Hydraulic Solver** engine in backend (`solver.py` & `main.py`) with unmitigated-first warm-starting optimization, automatically calculating both normal relief operation and worst-case unmitigated baseline overpressure.
  - Added **Global Telemetry Mode Switcher** pill in top Navbar (`[ 🟢 Mitigated ]` vs `[ 🔴 Unmitigated ]`) that globally switches telemetry across canvas lines, heatmaps, inspector panels, and bottom Data Panel tables.
- Added **Rupture Disc (`RuptureDisc` / `rupture_disc`)** safety equipment component:
  - Supports **Full Bore** ($C_v$ governed) and **Reduced Bore** (Bernoulli Orifice equation $Q = C_d A \sqrt{2 \Delta P / \rho}$ based on `orifice_diameter_mm`).
  - Evaluates as intact at the start of each simulation run ($P_{\text{in}} < P_{\text{burst}}$); bursts 100% open if burst pressure is reached.
  - Added mechanical diaphragm SVG symbol (`RuptureDiscNode.jsx`), inspector Safety Assessment Card (`RuptureDiscDetails.jsx`), Property Editor controls, and registered item under `Pressure & Flow Control` in Sidebar.
- Audited and sanitized all 10 pre-built `.wlf` example PFD files, removing redundant `pipe_diameter` JSON attributes from orifice-like nodes (`Orifice`, `CheckValveOrifice`, `RuptureDisc`).
- Implemented automated **ID Deduplication & Sanitization Guard** inside `loadData()` in `App.jsx` to resolve non-unique or duplicate node/edge IDs on-the-fly upon diagram loading/importing.
- Fixed lube oil Vogel viscosity calculation formula in `FluidProperties` to accurately compute dynamic viscosity across temperature ranges (e.g., ISO VG 46 cold start at 10 °C evaluating to ~215 mPa·s / 240 cSt).
- Implemented dynamic Reynolds number ($Re$) dependent viscosity corrections across `Orifice`, `CheckValveOrifice`, `LinearControlValve`, `RemoteControlValve`, `CheckValve`, `LinearRegulator`, `Filter`, and `HeatExchanger` equipment nodes, capturing low-$Re$ viscous friction losses under cold-start conditions.
- Added **Check Valve (Non-Return Valve)** equipment with configurable flow coefficient ($C_v$), cracking pressure, backflow prevention, SVG symbol, and property editor integration.
- Added **Check Valve with Orifice** equipment combining non-return check valve seat logic with Bernoulli bypass orifice restriction math from `Orifice` equipment for controlled sub-cracking and reverse bypass flow.
- Fixed **3-Way TCV (Temperature Control Valve)** network residual pressure coupling and telemetry propagation in the solver.

### 🎨 Visualizations & Heatmaps
- Separated Volume Flow (`l/min`) and Velocity (`m/s`) into dedicated heatmaps with individual auto-scaling and custom range controls.
- Added **Global vs. Case-Specific Auto-Scaling** toggle (`Global` check mark box) in the Heatmap Legend, defaulting to global auto-scaling across all operating cases.
- Fixed Heatmap pipe stroke rendering by removing CSS `!important` overrides, enabling vibrant HSL pressure, temperature, flow, and velocity gradient displays across all pipes.
- Implemented per-case telemetry storage and switching, dynamically updating canvas line flow metrics, Data Panel process values, and Heatmaps when switching active operating cases.

### 🔐 Admin Hub & Registration Backlog
- Added **First-Time Admin Setup** modal on launch when no admin user exists in the database.
- Added **Registration Approval Backlog** for admins to approve or reject self-registered user accounts before login.
- Added **User Management** panel to view registered users, update roles (`user` / `admin`), and delete accounts.
- Added **Database Inspector & Diagram Manager**:
  - Open any user diagram directly onto the active canvas.
  - Reassign diagram ownership between users via inline dropdowns.
  - Duplicate, rename, export `.wlf` files, and delete diagrams with popup confirmation.

### 🎨 UI & Layout Polish
- Updated static pressure column headers in Data Panel table and CSV export to specify absolute pressure engineering units (`P Start (bara)` and `P End (bara)`).
- Reorganized UI layout: full vertical height Sidebar (`100vh`) with WälFlow logo top header, left-aligned **Run Simulation** button and Case Selector in Navbar without lightning icon, vertical divider grouping, and standardized controls.
- Standardized top Navbar typography (`Inter` font family, `12px` font size, `600` font weight across all buttons and `<select>` dropdowns) and updated auth controls to pair `🔒 Sign In` and `🔓 Sign Out` with clean text-only username display.
- Added configurable `RELEASE_STAGE` (`Beta`) constant in `constants.js` and rendered clean baseline-aligned version text (`v0.1.1 • Beta`) matching the `#395253` brand dark letter color next to the WälFlow logo in the top Navbar.
- Introduced **Top Navbar** (`Navbar.jsx`) housing WälFlow logo, primary **Run Simulation** action, canvas file operations (**Export**, **Import**, **Clear Canvas**), **Cloud Projects**, **Admin Hub**, and user auth status.
- Refactored **Sidebar** (`Sidebar.jsx`) to focus strictly on component drag & drop, global settings, and stats diagnostics, with unified tab styling (`#395253` dark teal active state).
- Added `# Design & Styling Philosophy` reference section in `GEMINI.md` defining color tokens, button state rules, and component guidelines.
- Redesigned sidebar header with WälFlow logo and sleeker user account pill bar.
- Clicking WälFlow logo opens the Help & Info modal directly to the "About & Copyright" tab.
- Reordered Help & Info modal tabs: **Keyboard Shortcuts**, **User Guide**, and **About & Copyright**.
- Unified design system and styling across all modals (`LoginModal`, `AdminSetupModal`, `AdminHubModal`, `ProjectManagerModal`, `HelpInfoModal`) using dark teal glassmorphism theme and custom gradients.

### 📚 Documentation & Examples
- Standardized equipment, tag, junction, and pipe naming in the example **API 614 Lube Oil System** diagram (`Example_API_614_LOS.wlf`) according to API 614 standard practices (replacing project-specific tags like `FO-3041A` and frame codes `RB35`/`RB28`).
- Added **Greeting Canvas** as the default initial application view featuring a centerpiece "WELCOME TO WALFLOW" introductory note and a ready-to-run demo hydraulic circuit.
- Added informative canvas note callout bubbles to all pre-configured example hydraulic diagrams to explain diagram context and hydraulic principles.

### ⚙️ System & Proxy Fixes
- Added backend retry logic during frontend startup for server connection stability.
- Migrated FastAPI startup handlers to modern `lifespan` context manager.
- Fixed Vite proxy configuration targeting `127.0.0.1:8000` to prevent IPv6 `ECONNREFUSED` connection issues.
