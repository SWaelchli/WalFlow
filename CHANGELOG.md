# Changelog

All notable changes to the WälFlow project will be documented in this file.

---

## [0.2.3] - Unreleased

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
