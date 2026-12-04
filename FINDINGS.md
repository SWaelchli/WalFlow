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

ID prefixes: `D-` standard deviation · `U-` UX audit · `R-` physics review · `S-` solver failure on a generated network · `P-` performance campaign (`walflow-performance` skill) · `F-` other

## Overview

The only place that holds the status. Every finding was checked against the code on the date in column **Check**.

| ID | Severity | Status | Check | Finding | Proposed solution | Owner | Phase | Source |
|---|---|---|---|---|---|---|---|---|
| F-01 | Medium | Review | 2026-12-04 | A draw on its minimum suction pressure pulls neighbouring static pressures below vacuum and below the vapour pressure, without a warning (Jeppson 48-pipe, all draws x2: Junction N13 at -0.018 bar(a), no run warning) | Decide first: (a) a run warning when a static port pressure is below the fluid's vapour pressure (any node, not only pumps and valves), and/or (b) the draw limit on static instead of total pressure, and/or (c) a default minimum suction pressure at the vapour pressure instead of 0 bar(a). Check what the existing cavitation/flashing checks cover | orch, phys | Physics | solver investigation |

## Roadmap

| Phase | Entries | Why this order | Exit check |
|---|---|---|---|
| Physics | F-01 | Needs a modelling decision before code | Decision recorded; a network with draws beyond what it can supply reports the low pressure; gate green |

The pump curve from datasheet points (audit finding U-07) is deferred to the ROADMAP.md item "Pump Curve from
Datasheet Points" (0.2.5).

## Plan

What each fix does and what gets better, in plain words. Order follows the roadmap.

- **F-01** a network pulled below vacuum by a draw on its suction limit gets a warning (or no longer goes there), instead of showing unphysical negative absolute pressures silently.

## Details

### F-01 Static pressure below vacuum next to a draw on its suction limit

- **Seen:** Jeppson 48-pipe example with every flow boundary's set flow x2 (also x1.5 and x3). The draws deliver 90 % of their set flow, held at the 0 bar(a) minimum suction pressure. The limit is on the total pressure at the boundary port, so static pressures nearby go below 0 bar(a): Junction N13 -0.018 bar(a), N23 -0.009, M5 -0.005. The run reports no warning.
- **Why it matters:** water flashes at about 0.023 bar(a) (20 °C) long before 0 bar(a); the reported operating point is not physical there, and the user is not told.
- **Open questions:** does the existing cavitation/flashing check cover junction ports or only pumps and valves; should the default minimum suction pressure be the vapour pressure; should the suction limit apply to static pressure.
