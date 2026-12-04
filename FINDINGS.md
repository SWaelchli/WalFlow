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

The only place that holds the status. Every finding was checked against the code on 2026-12-02 (column **Check**);
the `P-` rows on 2026-12-04.

| ID | Severity | Status | Check | Finding | Proposed solution | Owner | Phase | Source |
|---|---|---|---|---|---|---|---|---|
| P-03 | Low | Review | 2026-12-04 | Residual mass rows are a Python loop of `sum()` per node (`solver.py` `objective`, mass-row loop) | Static incidence matrix built once per network, times `w_mass * q`; flow-boundary rows from an index array. Class B (sum order changes): keep only if the snapshot comes out bit-identical (then class A), else reject | orch | Perf | profile |
| P-05 | Low | Review | 2026-12-04 | `objective` edge loop re-reads static per-edge data every call: `_outlet_of(edge)`, `atm_p` lookup per flow-boundary row, isinstance chain in `_get_node_p_out` (98k calls) | Precompute outlet index per edge and `atm_p` once per network; `locked_up` stays read per call (it can change between solves). Class A | orch | Perf | profile |
| P-04 | Low | Review | 2026-12-04 | `calculate_jacobian` "mcp" rows evaluate `row_residual` 6+ times per edge; each recomputes `pipe.stagnation_delta_p`, which does not depend on the perturbed pressures | Compute the pipe (and TCV) term once per edge for the pressure perturbations. Class A. Measure the mcp share first; reject if the saving is < 3 % | orch | Perf | profile |
| P-01 | Low | Review | 2026-12-04 | Jacobian mass-block cache (`self._mass_jacobian`) is keyed on `w_mass` identity; `_edge_weights()` returns a new array per hydraulic solve, so it rebuilds every solve | Key on the weight values (array equality); avoid the `list(v)` copies per call. Class A | orch | Perf | profile |
| P-06 | Low | Review | 2026-12-04 | `_solve_mixing` rebuilds upstream/arriving/mixes and `_fill_stagnant_temperatures` rebuilds its adjacency every call | Build the flow-independent parts once per network; flow-dependent selection stays per call. Class A | orch | Perf | profile |

## Roadmap

| Phase | Entries | Why this order | Exit check |
|---|---|---|---|
| Perf | P-03, P-05, P-04, P-01, P-06 | Largest expected saving first; P-03 only if bit-identical | Per card: snapshot `compare` verdict CLASS A, rule 1 met (see handover), gate green |

The pump curve from datasheet points (audit finding U-07) is deferred to the ROADMAP.md item "Pump Curve from
Datasheet Points" (0.2.5).

## Handover: performance campaign (2026-12-04)

Started with the `walflow-performance` skill; to be continued on another computer. Read the skill first.

**Done and pushed** (rows removed, the commits are the record):
- `29e7220` cold-start guess: flow-boundary edges start at their set flow. The Jeppson 48-pipe example needed 1957
  inner iterations (29 draw boundaries on their 20 MPa spring clamp, zero slope, near-singular Jacobian); now 10.
  Suite ~25-36 % faster. Class C, physics reviewer approved, regression rows in `test_warm_start_iterations.py`.
  The user accepted a rounding-level `max_residual` change (+2.8e-8 Pa) against the literal class C rule.
- `ddd6955` valve chart: flows equal up to rounding share one grid point (`_curve_flows`).
- `0b1d917` Jacobian built directly as CSR: bit-identical, assembly ~2.5x faster (~3-4 % of the suite).

**Where the time goes now** (cProfile after the above, profiler overhead ~2x): `_update_telemetry` ~44 %
(`_propagate_properties` ~32 %, `_solve_mixing` ~12 %), Newton ~36 % (`calculate_jacobian` ~29 %, `objective` ~12 %).
The property pass is the largest untouched area; P-06 is the only card there. A fresh profile may show a better card.

**Open decision: rule 1 proof.** On the first computer the suite `time` total varied 3-38 % between identical runs,
so no card of 3-5 % could meet the skill's "at least 5 % and 3x the noise". The user accepted, for P-02 only (class A,
bit-identical), an isolated replay benchmark instead, then removed that exception from the skill text. On the new
computer: take the baseline (`snapshot before`, `time` twice) and check the noise first. If the noise is low enough,
use the skill's rule as written; if not, ask the user before using the replay benchmark again.

**Replay benchmark used for P-02** (scratch script, not in the repo): wrap the changed code path in the
`profile_solver.py` suite to record its real inputs from one suite run, then time old and new code on those
inputs interleaved, 15 repeats each, two runs; compare best-of and median. A gain counts when it exceeds 3x the
best-of spread between runs and is about 3 % of the suite. A bench helper for this would go through `walflow-test-author`.

**Not proposed** (rejected at assessment): skipping the telemetry write-out in controller finite-difference solves
(instruments read it); factorisation reuse (`spsolve` ~1.6 %); a friction-factor cache (Re changes every iteration).

**Local files that do not travel** (git-ignored): `backend/tests/bench/performance_findings.md`,
`backend/tests/bench/perf_snapshots/`, `performance_log.md`. Delete them here; start a fresh baseline there.

## Plan

What each fix does and what gets better, in plain words. Order follows the roadmap.

- **P-03** one matrix product replaces the per-node loop that sums flows into each mass balance.
- **P-05** values that never change during a solve are looked up once instead of on every residual evaluation.
- **P-04** the pipe pressure drop of a check-valve or relief row is computed once instead of six times per Jacobian.
- **P-01** the fixed mass-balance part of the Jacobian is reused across hydraulic solves instead of rebuilt.
- **P-06** the network layout the temperature mixing needs is built once instead of on every property pass.

## Details
