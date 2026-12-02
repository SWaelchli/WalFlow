---
slug: pipe-catalogue-manager
name: Piping Materials & Catalogue Manager
locked: 2026-12-02
---

# Piping Materials & Catalogue Manager

## Who they are
Piping materials engineer who owns the company pipe class and fitting library. Imports
pipe classes from Equinor TR2000, keeps sizes, schedules, materials and roughness right,
and maintains fitting standards and control valve styles. Knows ASME B36.10, wall
thicknesses and K values by heart; models hydraulics only now and then. One wrong wall
thickness in the library ends up in every diagram that uses it.

## Goals (what they want to do)
- Import or update a set of pipe classes from TR2000 and check what changed
- Find one class, size and schedule in under 10 seconds and check its inner diameter
- Maintain fitting standards (K values) and control valve styles with a source per value
- Export the library as a backup and restore it on another server

## Constraints
- Desktop, 1920x1080, long sessions of table work
- Works from standards and TR2000 printouts; checks values digit by digit
- Has the pipe_manager role: may edit the catalogue, not users

## Pain triggers (what makes them close the tab)
- An import that reports "done" without saying what was added, changed or skipped
- Tables with hundreds of rows and no search, filter or sort
- Editing a value with no way to see which diagrams use it
- "Restore defaults" that wipes their work without a clear warning
- Inner diameter or roughness shown without units or rounded too far to check

## Wins (what makes them come back)
- Import shows a clear summary: added, updated, unchanged, failed with reasons
- Library export and import give back exactly the same library
- A diagram picks up a corrected class value in a way they can predict

## How to audit AS this persona
- Work only on the Catalogue page and the pipe fields of one test diagram
- Check every number against its standard value, with units
- Treat every bulk action (import, restore defaults) as dangerous: read the warning first
- Search and sort every table with a value you know exists

## Setup
- Account: `test_pipes` (pipe_manager), project "WalFlow Test Team".
- Before anything else: export the library (Catalogue page, Export library) to the session
  scratchpad, so step 8 can put it back.
- Viewport: 1920x1080, then 1280x720 for step 3.
- TR2000 needs internet; on the corporate PC the certificate fails (known, not an app
  bug): record step 2 as "not run" with that reason.

## Scenario script
Each step: do it, then log a finding for every "Pass when" that does not hold.

1. **Find a size.** Find a carbon steel class, DN50, schedule 40.
   Pass when: found in under 10 s by search or filter; inner diameter shows 52.5 mm
   (wall 3.91 mm) with units; roughness shown with its unit and source.
2. **TR2000 import.** Import two classes. Pass when: a summary lists added, updated and
   failed items with reasons, and the imported sizes match TR2000.
3. **Tables.** Sort and search every Catalogue table (pipe classes, fitting standards,
   control valve styles). Pass when: sorting is correct for numbers (DN10 before DN100),
   search finds partial names, and at 1280x720 the tables scroll without hiding headers.
4. **Fitting standards.** Edit one K value; enter a new fitting with its source.
   Pass when: the value is saved with unit and source, and the change is visible in a pipe
   of the test diagram that uses that fitting (state whether it needs a re-solve).
5. **Control valve styles.** Add a style; use it on a control valve in the test diagram.
   Pass when: it shows in the valve's inspector and solves.
6. **Effect on diagrams.** Change a class's roughness; reopen a diagram that uses it.
   Pass when: the app says whether the diagram uses the new value or keeps its own, and
   results change only if it says so.
7. **Library round trip.** Export library, import it on top.
   Pass when: nothing changes (same counts, same values), and the import summary says so.
8. **Restore defaults, then put it back.** Run Restore defaults; then import the export
   from Setup. Pass when: the warning says what will be lost before it happens, and the
   re-import returns the library exactly to its starting state.

## Edge and abuse cases
- Enter a wall thickness larger than half the outside diameter, a negative roughness, a
  duplicate class name and an empty size. Pass when: each is refused with a message.
- Import a corrupt library file and a file of another type. Pass when: refused, nothing
  half-imported.
- Try to edit the catalogue as `test_alice` (member). Pass when: edits are not offered
  and the reason is stated.
- Double-click Import and Restore defaults. Pass when: the action runs once.
- Use the XSS canary from `walflow.md` as a class name. Pass when: it never runs.

## Coverage owned
Catalogue page: pipe classes, sizes and schedules, roughness, fitting standards,
control valve styles, TR2000 import, library import and export, Restore defaults;
pipe_manager role; how catalogue changes reach diagrams.
