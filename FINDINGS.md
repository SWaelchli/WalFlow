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
| R-01 | Low | Review | Real | A flow boundary does not hold its set flow exactly: it is a soft constraint, so the reported flow drifts with the pressure the boundary must build (about +0.08 % at 8 bar: 130 → 130.1 L/min). The equipment doc does not state this tolerance. | Decide: make the constraint stiff enough that the error is below display precision (check convergence), or document the tolerance in flow_boundary.md. | orch, phys, test | 3 | Physics review 2026-12-02 |

## Roadmap

| Phase | Entries | Why this order | Exit check |
|---|---|---|---|
| 3 | R-01 | Solver accuracy; needs a decision and a physics review | Reference row green; physics review passed; gate green |

Commit each phase only when the user asks. The pump curve from datasheet points (audit finding U-07) is deferred to
the ROADMAP.md item "Pump Curve from Datasheet Points" (0.2.5).

## Plan

What each fix does and what gets better, in plain words. Order follows the roadmap.

### Phase 3: solver accuracy

**R-01 A flow boundary does not hold its set flow exactly.**
- *Check:* Real. The set flow is a soft constraint, so the flow drifts with the pressure the boundary has to build (130 → 130.1 L/min at 8 bar).
- *Change:* Decide first: stiffen the constraint until the error is below display precision (and check convergence), or state the tolerance in flow_boundary.md.
- *Better:* A flow boundary shows the flow it was set to, or the doc says why it does not.

## Details

### Physics review 2026-12-02

| ID | Details | Where | Test |
|---|---|---|---|
| R-01 | Spring `dp = k·(q − q_target)`, k = 1e7/(0.01·q_ref), so dq/q ≈ dp/1e9 against the pinned atmospheric node. Mass is balanced at nodes with edge densities. | [flow_boundary.py:104](backend/simulation/equipment/flow_boundary.py#L104), [flow_boundary.py:138](backend/simulation/equipment/flow_boundary.py#L138), [solver.py:1551](backend/simulation/solver.py#L1551) | Reference row: set flow held within display precision at high back-pressure |
