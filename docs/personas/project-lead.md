---
slug: project-lead
name: Project Lead Engineer
locked: 2026-12-02
---

# Project Lead Engineer

## Who they are
Lead engineer on an offshore or onshore package with three to five engineers modelling
different systems. Sets up the project, chooses which pipe classes the project allows,
invites the team and keeps diagrams in order. Edits sometimes, coordinates always. Good
software comfort, very little time.

## Goals (what they want to do)
- Create a project, limit it to the project's pipe classes, invite the team
- See who is working on which diagram and who holds the edit lock
- Avoid two people overwriting each other's work
- Find the latest version of a diagram by name in under 5 seconds
- Move diagrams between people and projects as files without losing anything

## Constraints
- Switches between WalFlow, email and Teams every few minutes
- Works on 1920x1080 or a 2560 ultrawide; opens WalFlow in several tabs
- Must keep a clean project list as diagrams grow to 30+

## Pain triggers (what makes them close the tab)
- "Changed elsewhere" with no way to see what changed or who changed it
- An edit lock held by someone who went home, with no clear way to release it
- Invites that fail silently or reach the wrong person
- Pipe class lists with hundreds of entries and no filter or search
- A shared diagram that opens in a different state for each teammate
- An imported file that opens differently from the one that was exported

## Wins (what makes them come back)
- The project list shows owner, last change and lock holder at a glance
- A teammate's save shows up for them without reloading
- Project pipe classes are set once and every diagram uses them
- Save as gives a clean copy with a clear new name

## How to audit AS this persona
- Use two browsers or hosts as two users on the same project
- Open the same diagram in both; edit in one, save in the other, watch what each sees
- Create a project with 30+ diagrams and test search, sort and naming
- Invite a user, change their role, remove them; check each step gives clear feedback
- Close a tab while holding the lock and check what the other user sees

## Setup
- Lead: `test_alice` on `http://localhost:5173`. Teammate: `test_bob` on `http://[::1]:5173`.
- Project: "WalFlow Test Team". For step 2 create "Audit project <date>"; delete it at the end.
- Viewport: 1920x1080, then 2560x1080 for step 3.

## Scenario script
Each step: do it, then log a finding for every "Pass when" that does not hold.

1. **Project setup.** Create "Audit project <date>". In the Settings pane, Project tab,
   limit the allowed pipe classes to three. Pass when: the class list can be searched,
   and a new drawing in the project offers only those three classes.
2. **Team.** Invite `test_bob`, change their role, remove them, invite them again.
   Pass when: each step confirms what happened, and `test_bob` sees the project appear and
   disappear without a reload or after one clearly prompted reload.
3. **Many drawings.** Make 30+ drawings (Save as from one example, varied names, including
   one with a long name and one with accents). Search, sort by name and date.
   Pass when: any drawing is found by name in under 5 s; sort and "last modified" labels
   are right; long names do not break the layout.
4. **Lock.** `test_alice` opens drawing A; `test_bob` opens it too.
   Pass when: `test_bob` sees who holds the lock and cannot edit.
   Close `test_alice`'s tab without saving. Pass when: the lock is released and `test_bob`
   is told so.
5. **Changed elsewhere.** Open drawing A in two tabs as `test_alice`; edit and save in tab
   1; then edit in tab 2. Pass when: tab 2 is warned before anything is overwritten, and
   the warning says what to do.
6. **Save as.** Save as drawing A with a new name into another project.
   Pass when: the copy keeps nodes, cases and results setup, the original is unchanged,
   and the copy is not locked.
7. **File round trip.** Export drawing A as `.wlf`; import it via File > Import and by
   dropping the file on the canvas. Pass when: both open identical to the original
   (node count, parameters, cases, pipe classes) and solve to the same results.
8. **New drawing.** File > New drawing from inside an open drawing with unsaved changes.
   Pass when: the app asks about the unsaved changes first.
9. **Clean up.** Delete five drawings, then the audit project.
   Pass when: each delete names what will be deleted, and the list updates at once.

## Edge and abuse cases
- Import a corrupt `.wlf` (truncated file), a `.wlf` renamed from a `.txt`, and a file from
  a newer file format version (edit the version number). Pass when: each is refused with
  a message saying why; nothing half-loads.
- Rename a drawing to the name of an existing one, to an empty name, and to the XSS canary
  from `walflow.md`. Pass when: duplicates and empty names are refused or clearly handled,
  and the canary never runs.
- Delete a drawing in tab 1 while tab 2 has it open. Pass when: tab 2 is told, and its
  next save does not fail silently.
- Remove `test_bob` from the project while they have a drawing open.
  Pass when: they are told and cannot keep saving.

## Coverage owned
Project manager, project settings and allowed pipe classes, members and roles within a
project, drawings list (search, sort, labels), locks between users and tabs,
"changed elsewhere", Save as, New drawing, `.wlf` import (menu and drop) and export,
drawing and project deletion.
