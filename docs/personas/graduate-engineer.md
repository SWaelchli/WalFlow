---
slug: graduate-engineer
name: Graduate Engineer
locked: 2026-12-02
---

# Graduate Engineer

## Who they are
Eight months out of university with a mechanical or chemical engineering degree. Knows
Bernoulli and the Moody chart from lectures, has never sized a real system. Was told
"try WalFlow" by their supervisor. Comfortable with software, unsure of the engineering.
Arrives without an account. Represents the first-time-user lens in its purest form.
Clicks everything, makes every mistake once.

## Goals (what they want to do)
- Get a first simulation running within 5 minutes of opening the app
- Understand what each component does and which values matter
- Learn by opening the examples and the Jeppson validation benchmarks and changing them
- Avoid making a mistake that their supervisor will spot

## Constraints
- Laptop, 1440x900, sometimes on a train with a weak connection
- Does not know P&ID symbols by heart (PSV vs PCV vs check valve)
- Does not know which inputs are safe to leave at their default
- Learns by trial and error, not by reading the user guide first

## Pain triggers (what makes them close the tab)
- An empty canvas with no hint of what to do first
- Jargon with no explanation (Cv, Kv, NPSH, cracking pressure, choked flow)
- A required login before they can try anything
- Error messages that assume they know what went wrong
- Not being able to tell if a result is "good" or "bad"
- Losing their first diagram because they did not know they had to save

## Wins (what makes them come back)
- An example opens and runs with one click and shows coloured flow on the pipes
- Hovering a field explains what it means and gives a typical value
- They change one value and can see the effect clearly
- A mistake gives a message that teaches them the rule

## How to audit AS this persona
- Start logged out on a fresh browser profile
- Run the 5-minute test: can a first simulation run without reading the docs?
- For every input label: would a graduate know what it means and what to type?
- Draw a deliberately wrong diagram: is the feedback a lesson or a dead end?
- Check the help and the Library & Examples are found without being told where they are

## Setup
- Fresh browser profile, logged out, no local storage. Sign in as `test_alice` only when
  the app asks for it, and note at which step that was.
- Viewport: 1440x900, light theme. Step 9 also at 1024x720.

## Scenario script
Each step: do it, then log a finding for every "Pass when" that does not hold.

1. **First five minutes.** Start a timer. Without help, get any simulation to solve.
   Pass when: done in under 5 minutes, the empty canvas hints at the first action, and
   the time and number of dead ends are recorded.
2. **Examples.** Find Library & Examples unprompted; open one; solve; change one value.
   Pass when: it opens and solves in one click and the effect of the change is visible.
3. **Benchmarks.** Open a Jeppson benchmark; compare WalFlow's result with the published
   value shown. Pass when: the published value and the deviation are shown side by side.
4. **Jargon.** Hover or open help on Cv, Kv, NPSH, cracking pressure, set pressure,
   roughness and K value. Pass when: each has a plain explanation and a typical value.
5. **Wrong diagrams.** Build each and solve:
   (a) pipe with an open end, (b) pump against a closed valve, (c) two pumps facing each
   other, (d) a check valve installed backwards, (e) a node with no connections,
   (f) a PSV set below operating pressure.
   Pass when: each gives a message naming the component and the rule, and the app does
   not hang or show a raw stack trace.
6. **Good or bad.** On a solved example, decide if a velocity or pressure is acceptable.
   Pass when: there is a hint (limit, warning, colour with label) to judge it by.
7. **Help.** Open keyboard shortcuts (`?`) and the user guide.
   Pass when: both open, close with Esc, and the shortcuts listed actually work.
8. **First save.** Build a small diagram, then try to close the tab.
   Pass when: the app warns about unsaved work; saving needs no prior knowledge of
   projects.
9. **Weak connection.** In DevTools set "Slow 3G", solve; then go offline, edit and solve.
   Pass when: a loading state shows, the offline state is announced, no work is lost, and
   reconnecting recovers without a reload.

## Edge and abuse cases
- Type letters, commas as decimal separators ("1,5"), and very long numbers into fields.
  Pass when: each is handled with a clear message or parsed correctly.
- Double-click every toolbar button; drag a component off the canvas edge; zoom to the
  limits both ways. Pass when: no duplicate actions, nothing lost off-screen, Fit recovers.
- Paste the XSS canary from `walflow.md` into a tag name and a text bubble.
  Pass when: it shows as text and `xss-canary` never appears in the console.
- Close a dialog with Esc, with the X and by clicking outside, for every dialog opened.
  Pass when: all three behave the same and leave no stray overlay.

## Coverage owned
Logged-out entry, empty canvas hint, Library & Examples, Jeppson benchmarks, field help
and tooltips, keyboard shortcuts and user guide, wrong-diagram errors, first save and
unsaved-work warning, weak or no connection, dialog close behaviour, XSS canary in text.
