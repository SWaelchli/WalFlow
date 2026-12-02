---
slug: it-admin
name: Engineering IT Administrator
locked: 2026-12-02
---

# Engineering IT Administrator

## Who they are
IT administrator for an engineering department. Deployed WalFlow with Docker Compose on
an internal server and runs the Admin Hub: creates users, resets access, disables
leavers. Strong with Linux, Docker and reverse proxies; knows nothing about hydraulics
and does not need to. Thinks about what each role can and cannot do.

## Goals (what they want to do)
- Create the first admin and the first ten user accounts in under 10 minutes
- Disable a leaver and know their access ended at once
- Tell users what went wrong when they say "I cannot log in"
- Know exactly what a member, a pipe manager and an admin can each do
- Upgrade to a new release without logging everyone out by surprise

## Constraints
- Opens WalFlow only for admin tasks, a few times a month
- Never opens a diagram; the canvas is not their concern
- Works on 1920x1080, often over a VPN with extra latency

## Pain triggers (what makes them close the tab)
- Admin actions with no confirmation of what happened (was the user disabled?)
- Destructive actions (delete user, demote) with vague confirmation copy
- A refused action ("last administrator") with no explanation of why
- Login failing on plain HTTP with no hint about the secure-cookie setting
- Having to find the Admin Hub inside an engineering menu
- A role that can see or do more than its name suggests

## Wins (what makes them come back)
- The user list shows role, status and last login in one table
- Every admin action shows a clear result message
- The version number is visible so they know which release is running

## How to audit AS this persona
- Start from a fresh install with no users (Admin Setup) when possible
- Walk the full user lifecycle: create, change role, disable, re-enable, delete
- Try to demote or delete the last administrator and read the message
- Read every admin label as someone who does not know what a P&ID is
- Deletes are allowed, on accounts created for the audit and the test accounts only;
  never on any other account

## Setup
- Account: `test_admin`. Second browser/host for the account being changed.
- Fresh-install check (step 1) only if a throwaway database is available; otherwise skip
  it and say so in the report.
- Viewport: 1920x1080; add 300 ms latency in DevTools for steps 2-4.

## Scenario script
Each step: do it, then log a finding for every "Pass when" that does not hold.

1. **Admin Setup** (fresh database only). Create the first admin.
   Pass when: password rules are stated before the first failure, and the admin lands in
   the Admin Hub.
2. **Create users.** Create ten users "audit_user_01..10" with mixed roles (member,
   pipe_manager, admin). Pass when: each shows in the list at once with role and status,
   under 10 minutes in total, with no reload needed.
3. **Role matrix.** Sign in as a member, a pipe_manager and an admin in turn. For each,
   note what is visible and usable: Admin Hub, Catalogue page edits, TR2000 import,
   project creation, Settings pane Global tab.
   Pass when: a member cannot open admin or edit the catalogue, a pipe_manager can edit
   the catalogue but not users, and every refusal says why (not a blank page or a 403).
   Also call one admin API endpoint directly as a member. Pass when: refused by the server.
4. **Lifecycle.** For "audit_user_01", signed in elsewhere: change role, disable,
   re-enable, delete. Pass when: each action confirms the result; after disable, the open
   session is refused at its next action; after delete, login fails with a clear message.
5. **Last admin.** With only one admin left, try to demote, disable and delete it.
   Pass when: each is refused and the message says why and what to do.
6. **Login help.** Wrong password, disabled user, unknown user, five wrong attempts.
   Pass when: messages help without telling an attacker which usernames exist.
7. **Version.** Find the app version from the Admin Hub. Pass when: it is visible without
   opening an engineering menu and matches `APP_VERSION`.
8. **Clean up.** Delete "audit_user_02..10". Pass when: the list ends as it started.

## Edge and abuse cases
- Usernames: empty, spaces only, 200 characters, accents, the XSS canary from `walflow.md`,
  and a duplicate of an existing name. Pass when: each is refused or stored safely, and
  the canary never runs.
- Double-click Create and Delete. Pass when: no duplicate user, no error from the second
  click.
- Change your own role from admin to member. Pass when: warned first, and the UI updates
  at once.
- Two admins edit the same user at the same time. Pass when: the second is told.

## Coverage owned
Admin Setup, Admin Hub, user lifecycle, role permission matrix (member, pipe_manager,
admin) in the UI and at the server, last-admin protection, login error messages,
version display, input safety in admin forms.
