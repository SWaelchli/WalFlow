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
| R-01 | Low | Review | The heat exchanger scales UA with the process flow by a fixed exponent (0.6 air-cooled, 0.8 water-cooled). Only the tube-side film coefficient follows the process flow, so the effective exponent depends on the tube side's share of the total resistance (often 0.1-0.3 for air coolers with water or light hydrocarbons, near 0.8 for viscous oils). The air-cooled 0.6 has no source. | Replace the exponent by a resistance split: $1/UA = R_t (Q_r/Q)^{0.8} + R_o$, with one input, the tube-side share of the resistance at the rating point (from the data sheet: service U / tube-side film coefficient), and a sourced default; rating point unchanged. Decide the default, its source and whether water coolers use it too. | orch + phys, fe, test | — | Physics review of the air cooler rating, 2026-11-25 |
| F-05 | Low | Open | Equipment docs cite tests by old names that no longer exist (35 names of the form `test_f1_xx_...`, e.g. in relief_device.md, pump, pipe, valve and fluid docs); the tests were renamed when finding IDs were removed. Section 7 traceability is broken and the old names keep finding-style IDs in the docs. | Replace each name by the current test name (grep `def test_` in backend/tests); add a docs-sync check that every test named in an equipment .md exists (the instruction-paths regression test may be extended). | orch, test | — | Code review, 2026-11-25 |

## Roadmap

No phase scheduled (R-01 and F-05 are unscheduled).

Commit each phase only when the user asks.

## Details

| ID | Details | Where | Test |
|---|---|---|---|
| R-01 | API Std 661 gives no rating method or correlation (data sheet: service and clean transfer rate, inside fouling; rating programs such as HTRI also list tube- and air-side film coefficients), and manufacturers state performance at the design point, not a flow exponent. Model: `heat_exchanger.py` `calculate_temperature`, $UA = UA_r (Q/Q_r)^n$, $n$ = 0.6 air-cooled, 0.8 water-cooled (HX-02, Dittus-Boelter, unverified). At fixed airflow the air-side coefficient is constant, so for an air-side-dominated cooler UA barely changes with process flow: below rated flow the model cools less than reality (conservative), above it more. Exact at the rating point. **Proposal:** split $1/UA_r = R_t + R_o$ with the tube-side share $x = R_t / (R_t + R_o)$ as input (default from literature, e.g. Kröger, *Air-cooled Heat Exchangers and Cooling Towers*, or the Heat Exchanger Design Handbook, to be read and cited); laminar tube-side flow needs its own law (Nu nearly constant). Keep the file format compatible: missing share → today's behaviour or the default, to be decided. | `heat_exchanger.py` `calculate_temperature` (~L180-192); `heat_exchanger.md` §3.2, §6; register HX-02 and a new claim for the split; inspector field | Reference rows: air cooler with tube-side share 0.2 at 50 % and 150 % of rated flow against an independent resistance calculation; rated point unchanged |
| F-05 | Found by the Phase 3 code review in heat_exchanger.md (fixed there). Remaining: every `test_f1_*` name in backend/simulation/equipment/*.md and docs/*.md has no matching `def` in backend/tests (35 names). | `backend/simulation/equipment/*.md` section 7; `docs/` | Docs-sync test: every `test_...` named in an equipment .md exists as a test function |
