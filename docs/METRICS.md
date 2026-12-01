# Metrics report — Milestone 3

Collected 2026-11-30 from the repository, GitHub Actions and local test runs.

## 1. Coverage trend (unit + component tests, `npm run test:coverage`)

| Version | Tests | Statements | Branches | Functions | Lines |
|---|---|---|---|---|---|
| `milestone-1` / v0.1.0 | 0 (no automated tests yet) | — | — | — | — |
| `milestone-2` / v0.2.0 | 54 | 83.7 % | 77.9 % | 83.0 % | 84.9 % |
| `milestone-3` / v1.0 | 55 | 83.9 % | 77.9 % | 83.3 % | 85.1 % |

The global gate (≥ 80 % statements) is enforced in CI. It fired once in M3: the new web map stub arrived untested and coverage dropped to 79.1 %, CI failed PR #5, and a test was added before merging. Pure logic (`src/lib/logic.ts`) stays at 100 % statements.

Integration tests (live backend, not counted in line coverage): 23 at M2 → 30 at M3. On the final code, the suite passed 30/30 in 4 of 5 consecutive runs; one run had a single intermittent failure (most likely the realtime-delivery test, which depends on network timing). Recorded as a known limitation.

## 2. Code-quality indicators

| Indicator | Value at v1.0 |
|---|---|
| TypeScript (`strict`) errors | 0 |
| ESLint errors / warnings | 0 / 2 (both `react-hooks/exhaustive-deps` on `buildMatch`, reviewed as intentional — see QA-PLAN) |
| CI pass rate (all CI runs on the official repo) | 12 succeeded, 4 failed, 1 cancelled → 71 % of completed runs green; every failure was fixed before merge |
| App source / test source | 1,987 lines / 975 lines (test-to-code ≈ 0.49) |
| Bugs logged with cause + fix | see `BUGLOG.md` (every bug found during development has an entry) |

## 3. Deployment frequency

CD (`.github/workflows/deploy.yml`) was added in Milestone 3. Every push to `main` runs the unit tests, exports the web build and deploys it to GitHub Pages.

| Period | Deployments | Notes |
|---|---|---|
| Milestones 0–2 | 0 | app was run locally only |
| Milestone 3 (since 2026-11-30) | see the "Deploy web app" run history | first deploy succeeded in 1 m 29 s (build 1 m 20 s, deploy 9 s) |

Lead time from merge to live: about 1.5 minutes. Because CD was introduced at the end of the semester, deployment frequency is a starting baseline rather than a trend; in steady state every merged PR is a deployment.

## 4. Commits per milestone (`git shortlog -sn --no-merges`)

| Range | Commits | By author |
|---|---|---|
| milestone-0 → milestone-1 | 22 | Arda 8 · Karthik 7 · Margulan 7 |
| milestone-1 → milestone-2 | 20 | Margulan 11 · Arda 6 · Karthik 3 |
| milestone-2 → milestone-3 | see `git shortlog -sn --no-merges milestone-2..milestone-3` | |

Commit counts are a rough indicator only; see the contribution statements in the final report.
