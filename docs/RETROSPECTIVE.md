# Semester retrospective

> Drafted from the project record (git history, bug log, reports). Team members: add or correct anything from your own experience before submission.

## What went well
- **A working app at every milestone.** Gating each step on a two-device acceptance test kept `main` runnable from M1 on, which is exactly the course's agile requirement.
- **Privacy enforced in the database, not the UI.** Row Level Security and triggers made the double opt-in structural, and when gaps were found (SEC-1, SEC-2, the hidden-pin bypass) they were fixed with failing tests first and before/after evidence.
- **Tests found real bugs.** Lint found a profile leaking across accounts, E2E found buttons hidden under the status bar, integration tests found three access-control holes, and the CI coverage gate stopped an untested change in M3.
- **Cheap infrastructure.** The whole stack ran on free tiers (Supabase, GitHub Actions, GitHub Pages).

## What didn't go well
- **Work concentrated on one machine.** Only one team member had a Mac, so most coding happened on it. This made contribution hard to read from git history, and contribution statements had to carry that information. We should have set up per-person clones and branches from M1.
- **Plans slipped quietly.** The Socket.io presence server and embedding-based ranking were promised for M2, deferred to M3, and finally dropped. They should have been re-scoped explicitly at M1 instead of carried forward.
- **Late-night integration.** Several milestones were packaged on the due date (migrations applied late, CD added on the final night), which is why deployment frequency is only a baseline.
- **Free-tier fragility.** The Supabase project paused several times, including right before grading.

## What we would do differently
1. One branch and one PR per person per task from day one, even when sharing a machine (`git commit --author` when someone else is driving).
2. Threat-model before writing access rules.
3. Set up CI/CD in the first week, not the last.
4. Re-scope at each milestone instead of carrying deferrals forward.
5. Use AI assistance, but keep the rule that worked: nothing merges until it has run on a device and passed tests.

## Final status vs. the proposal
- **Delivered:** accounts, map with list fallback, check-in with visibility opt-in, live presence, double opt-in matching, realtime ephemeral chat with 6 h expiry, interest ranking, security hardening, four levels of tests, CI, CD, containerized local setup, public web deployment.
- **Not delivered:** Socket.io presence service (Supabase Realtime does the job), embedding-based ranking (exact shared interests instead), geofenced check-in, Android verification.
