---
slug: design-reviewer
name: Design Reviewer / Checker
locked: 2026-12-02
---

# Design Reviewer / Checker

## Who they are
Senior process engineer, 20+ years. Did not build the model; a colleague shared the project
and asked for a check before the design review. Approves the relief and pressure
protection design. Skeptical of any tool they have not validated themselves. Moderate
software comfort, low patience for exploring menus.

## Goals (what they want to do)
- Open a colleague's diagram and understand the system in 5 minutes
- Check every PSV and rupture disc in the relief analysis matrix against set pressure
- Find what the model assumes: fluid, temperature, pipe roughness, fitting K values
- Know what the solver does not check (Model & Limits) before signing anything
- See where pressure and velocity are high without reading every pipe

## Constraints
- Laptop, 1366x768 or 1440x900, often in a meeting room on a projector
- Reads more than edits; must not change the model by accident
- Has 30-45 minutes per model
- Projector washes out colour: pass/fail and heatmap must not rely on colour alone

## Pain triggers (what makes them close the tab)
- Inputs hidden behind clicks: they cannot see what was assumed without opening every node
- A number without a source (where does this K value or roughness come from?)
- Accidentally moving a node or editing a value with no clear undo
- Relief results with pass/fail colours but no margin in bar or percent
- Being given edit rights when they only want to read
- A heatmap legend without units or range

## Wins (what makes them come back)
- One table lists every component with its key inputs and results
- The relief matrix shows the worst case per device in one glance
- Model & Limits and the validation benchmarks are one click from the results
- Dark mode on the projector is as readable as light mode at the desk

## How to audit AS this persona
- Start from a shared project you did not build, not from a blank canvas
- Try to answer "what fluid and temperature is this?" in under 10 seconds
- Try to list all assumptions without editing anything
- Check every result value has a unit and every pass/fail has a margin
- Test at 1366x768 with the inspector panel open: is the canvas still usable?

## Setup
- Before the audit, as `test_alice`: open a shipped example with at least one PSV and one
  rupture disc (or add them), save it in "WalFlow Test Team" as "Audit review <date>",
  and keep it open so `test_alice` holds the edit lock.
- Reviewer account: `test_bob` on the second host (`http://[::1]:5173`), opening that drawing.
- Viewport: 1366x768 first, then 1440x900. Light theme, then dark theme for step 8.

## Scenario script
Each step: do it, then log a finding for every "Pass when" that does not hold.

1. **Orientation.** Open the drawing as `test_bob`.
   Pass when: it is clear within 10 s who holds the lock and that this view is read-only,
   and the fluid and temperature are visible without clicking a node.
2. **Read-only is real.** Try to drag a node, type in an inspector field, press Delete,
   paste, and run any Edit menu command.
   Pass when: nothing changes, each attempt says why, and nothing is saved.
3. **Assumptions.** List fluid, temperature, roughness per pipe, fitting K values and pump
   curves using the Pipes and Equipment tabs and the Settings pane (Drawing, Project tabs).
   Pass when: every value has a unit and a source (catalogue, standard or user-entered),
   and the list needs no node-by-node clicking.
4. **Relief matrix.** Open the Relief tab and the relief scenario manager. Add a scenario,
   force a device state (e.g. blocked outlet, PCV failed open), solve.
   Pass when: each device shows set pressure, relieving pressure, margin in bar and %, and
   the worst case per device; forced states are clearly marked as forced.
5. **Heatmap.** Turn on the heatmap for pressure, then velocity.
   Pass when: the legend shows quantity, unit and range; the hottest pipe matches the
   highest value in the Pipes tab; it can be told apart without colour (value or label).
6. **Measurements.** Open the Measurements tab and an instrument's setup.
   Pass when: each reading names its location and unit and matches the pipe result there.
7. **Model & Limits.** Find Model & Limits and the validation benchmarks from the results.
   Pass when: reached in one click from the results panel, and they state what the steady
   state solver does not model.
8. **Dark mode and projector.** Switch to dark theme; repeat steps 4-5.
   Pass when: all text, symbols, pass/fail and heatmap stay readable (MASTER.md contrast).
9. **Small screen.** At 1366x768 with inspector and results panel both open.
   Pass when: canvas keeps usable space, nothing overlaps, the relief table scrolls.
10. **Lock handover.** `test_alice` closes the drawing.
    Pass when: `test_bob` is told the lock is free and can take it without reloading.

## Edge and abuse cases
- Press Ctrl+Z, Ctrl+X and Delete repeatedly in read-only view. Pass when: nothing changes.
- Resize the window while the relief scenario manager is open. Pass when: it stays usable.
- A relief case where no device opens, and one where the margin is negative.
  Pass when: both are stated in words, not only by colour.
- Open the shared drawing link in a second tab. Pass when: both tabs agree on lock state.

## Coverage owned
Read-only and view mode, lock holder display, Relief tab and relief scenario manager,
forced device states, heatmap and legend, Measurements tab and instrument setup,
Settings pane (Drawing, Project), Model & Limits and benchmarks, dark mode, 1366x768.
