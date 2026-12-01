# Risk register and maintenance / support plan

## Risk register (status at v1.0)

| # | Risk | Likelihood | Impact | Mitigation in place | Owner action |
|---|---|---|---|---|---|
| R1 | Supabase free tier pauses after ~1 week idle → app shows network errors | High | High (app unusable) | Documented in README; resume takes 2–3 min | Check the dashboard before any demo/grading; upgrade or schedule a keep-alive ping if the app is kept live |
| R2 | Self-declared check-in: a script can move a visible pin between venues to see who is there | Medium | High (location privacy) | SEC-1 + `…000010` require being checked in *and* visible; venue counts are anonymous | Geofenced check-in and rate-limiting pin changes (next release) |
| R3 | `main` not branch-protected → a failing change can be merged | Medium | Medium | CI runs on every PR; team convention is merge-on-green | **Resolved:** branch protection requires the CI check (admins can still bypass) |
| R4 | Official repo's GitHub Pages not enabled → live site served from a team member's personal repo | Medium | Medium | Same workflow runs in both repos | **Resolved:** Pages enabled; https://arcce9.github.io/BeerChat/ is primary, the personal repo is a mirror |
| R5 | Flaky integration test (1 failure in 5 runs, network-timing dependent) | Medium | Low | Suite is not a merge gate; re-run confirms | Identify the test and add a retry/longer settle window |
| R6 | Email confirmation disabled for the demo → fake accounts | High | Medium | Documented; RLS limits what any account can see | Re-enable confirmation and raise password minimum before real users |
| R7 | Dependency drift (Expo SDK, React Native) | Medium | Medium | Lockfile + `npm ci` in CI and Docker | Run `npx expo install --check` each SDK release |
| R8 | Web build has no map (native-only library) | Certain | Low | Web opens on the venue list (BC-11) | Evaluate a web map library if web becomes a primary platform |
| R9 | No abuse reporting / blocking | Medium | Medium | Double opt-in, 6 h chat expiry, unmatch dissolves chat | Add report/block before a public launch |

## Maintenance and support plan

**Routine**
- Every change goes through a PR with green CI; merging to `main` deploys automatically (CD).
- Database changes are new migration files only; apply with `supabase db push` and run `npm run test:integration` afterwards.
- Monthly: `npm outdated` / `npx expo install --check`, `npm audit`; update in a PR.
- Before any demo: wake Supabase, run `npm run seed:demo`, open the live URL.

**When something breaks**
1. App shows network errors → check Supabase status (R1) and resume.
2. Deploy failed → open the "Deploy web app" run; the build step runs `npm test` first, so a failing test is the usual cause.
3. A user reports seeing someone they shouldn't → treat as a security incident: reproduce with an integration test, fix in a migration, record before/after evidence like SEC-1…3.
4. Log every bug in `docs/BUGLOG.md` (symptom, cause, fix, lesson).

**Rollback**
- Web: re-run the "Deploy web app" workflow on the previous good commit, or `git revert` the bad merge (CD redeploys).
- Database: forward-fix with a new migration; never edit an applied one.

**Support contacts:** the three team members (README). The project is a course deliverable; there is no on-call commitment after the semester.
