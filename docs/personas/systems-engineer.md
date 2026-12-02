---
slug: systems-engineer
name: Lube & Seal Oil Systems Engineer
locked: 2026-12-02
---

# Lube & Seal Oil Systems Engineer

## Who they are
Mechanical engineer, 8 years in rotating-equipment auxiliaries. Designs lube and seal oil
skids: tank, two pumps, coolers, duplex filters, control and relief valves, headers to
bearings. Knows hydraulics cold (Darcy-Weisbach, pump curves, ISO VG viscosity at
temperature). Has used AFT Fathom or a spreadsheet for years. New to WalFlow. This is the
main daily user, and the one who will notice a wrong number.

## Goals (what they want to do)
- Build a 20-40 component skid diagram from a blank canvas in under 30 minutes
- Check pump duty point, header pressure at each bearing and PCV/TCV opening
- Run cold start (ISO VG 46 at 10 °C) and normal (50 °C) as operating cases side by side
- Read pressure, flow and velocity on any pipe without opening three panels
- Trust the numbers: a result they can check by hand must match their hand calculation

## Constraints
- Desktop, 1920x1080 plus a second monitor with the vendor datasheet open
- Works in SI units (bar g, m³/h, °C, mm); hates converting
- A design review is due Friday; tolerates a learning curve of about one hour, not a day
- Keyboard-heavy: expects Ctrl+C/V/Z/Y, Delete, arrow keys and Esc to work on the canvas

## Pain triggers (what makes them close the tab)
- A diagram that "does not converge" with no hint which component or connection is wrong
- Results that look plausible but are silently outside the fluid's valid temperature range
- A result that disagrees with their hand calculation, with no way to see why
- Losing 20 minutes of drawing to a refresh, a crash or an unsaved tab
- Port direction rules that are not visible on the symbol (which side is the inlet?)
- Entering a pump curve point by point when the datasheet has six points in a table
- Undo that skips a step, or undoes something other than the last action

## Wins (what makes them come back)
- Changes a valve setting and sees the new header pressure at once
- Copies a working filter + cooler block and pastes it for the standby train
- Exports a results table they can paste straight into the design report
- The hand check matches to the second decimal

## How to audit AS this persona
- Build a realistic skid from scratch, do not start from an example
- Read every unit label: is it the unit they work in, and is it shown next to the number?
- For every solver warning or error: does it name the component and what to change?
- Compare two operating cases: can they see the difference without switching back and forth?
- Use the keyboard for copy, paste, delete and undo; check each one works on the canvas
- Do the physics checks in the script with a calculator, not by eye

## Setup
- Account: `test_alice` (member), project "WalFlow Test Team", new drawing "Audit skid <date>"
- Viewport: 1920x1080, light theme; repeat step 9 at 1280x720
- Units: SI (bar g, m³/h or L/min, °C, mm)

## Scenario script
Each step: do it, then log a finding for every "Pass when" that does not hold.

1. **Physics check: one pipe.** Pressure boundary → pipe (100 m, DN50 sch 40, steel,
   ε = 0.045 mm) → flow boundary at 130 L/min, water at 20 °C. Read the pipe's own ΔP
   (not the boundary difference, which also holds the entry velocity head).
   Pass when: ΔP = 0.23 bar ± 5 %, Re ≈ 52 000, velocity ≈ 1.0 m/s.
   Repeat with ISO VG 46 at 20 °C. Pass when: ΔP = 1.36 bar ± 5 %, flow shown as laminar
   (Re ≈ 390). These are the reference values in `backend/simulation/equipment/pipe.md` §3.3.
2. **Physics check: temperature.** Same VG 46 line at 10 °C and at 50 °C.
   Pass when: ΔP at 10 °C > ΔP at 20 °C > ΔP at 50 °C, and the ΔP ratio between two
   temperatures follows the dynamic viscosity ratio shown in the fluid properties (within 5 %).
3. **Build the skid** (25-40 components): tank → two centrifugal pumps in parallel with
   check valves → duplex filter → cooler (heat exchanger) → PCV (linear control valve)
   to header → three bearing branches with orifices → return to tank. Add a PSV on the
   pump discharge, a reducer, a junction with 3+ ports and a text bubble.
   Pass when: every port direction is clear on the symbol before connecting, and the
   diagram solves first time or the error names the faulty component.
4. **Pump curve.** Enter a six-point curve from a datasheet (paste a table if the field
   allows it; otherwise note how many clicks it takes).
   Pass when: the duty point lies on the entered curve (read the curve at the solved
   flow, head within 2 %), and pump ΔP equals the system ΔP it feeds.
5. **Physics check: balances.** At every junction with 3+ ports, add the flows.
   Pass when: in = out within 0.1 %. Along one branch, add the component ΔPs.
   Pass when: the sum equals the pressure difference between its ends within 0.01 bar.
6. **Cases.** Create case "Cold start" (VG 46, 10 °C) and "Normal" (50 °C), then Solve all.
   Pass when: both results are visible in the Cases tab without re-solving, each shows its
   own temperature, and the PCV opening differs between cases in the expected direction.
7. **Edit and keyboard.** Select the filter + cooler block, copy, paste, rotate, duplicate,
   select all, delete one node, undo three times, redo twice, all with the keyboard.
   Pass when: each undo reverses exactly one action, pasted nodes keep their parameters
   and get new tags, and nothing outside the selection moves.
8. **Every remaining equipment type.** Add and solve at least once each: volumetric pump,
   check valve orifice, calibrated restriction, three-way TCV, remote control valve,
   linear regulator, rupture disc, instrument node, measure point, flow boundary.
   Pass when: each has a working inspector, sensible defaults with units, and a result.
9. **Results out.** Export CSV and export `.wlf`; open the CSV in a text editor.
   Pass when: the CSV has headers with units, one row per component, and the numbers match
   the screen. Repeat steps 3-5 at 1280x720: inspector and results panel stay usable.
10. **Save, refresh, reopen.** Save, refresh the browser, reopen the drawing.
    Pass when: everything from steps 3-8 is back, including cases and the pump curve.

## Edge and abuse cases
- Enter 0, a negative value, 1e9, an empty field and text ("abc") in length, diameter,
  flow and set pressure. Pass when: each is refused or warned with a message naming the field.
- Pump against a closed valve; two pressure boundaries with no path; a loop with no source.
  Pass when: the error names the component and suggests a fix; the app does not hang.
- Click Solve five times quickly, and edit a value while a solve runs.
  Pass when: one result set shows, matching the last input, with no stale numbers.
- Refresh with unsaved changes. Pass when: the app warns before the work is lost.
- Set a temperature outside the fluid's valid range. Pass when: a visible warning, not a
  silent result.

## Coverage owned
Canvas building, all equipment types and their inspectors, pump curves, Edit menu
(copy, paste, duplicate, rotate, select all, delete, undo, redo), operating cases and
Solve all, Pipes and Equipment results tabs, CSV and `.wlf` export, solver warnings and
errors, invalid input, the physics checks.
