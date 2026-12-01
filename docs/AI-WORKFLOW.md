# AI-assisted development — disclosure and record

## Disclosure
BeerChat was built with an AI coding assistant (Anthropic's Claude, used through Claude Code) acting as a pair programmer. A team member described the goal, the assistant proposed and wrote changes, and a team member ran them on the simulator, reviewed them and committed. Commits made this way carry a `Co-Authored-By: Claude …` trailer, so the git history shows which commits were AI-assisted.

## The disclosed feature: Milestone 3 web deployment (PR #5)

**What was asked:** "Deploy the app to a public URL with a CD pipeline and containerize it, using only accounts we already have, tonight."

| Step | AI proposal | Decision | Why |
|---|---|---|---|
| Hosting | Deploy the web build to Vercel, plus Expo EAS Update for phones | **Rejected** | Neither account was signed in on the team machine, and creating accounts was out of scope for the night; GitHub (already authenticated) was enough |
| Hosting (2nd) | GitHub Pages through GitHub Actions | **Accepted** | Free, no new accounts, and the deploy job doubles as the CD pipeline |
| Web build | Static (pre-rendered) Expo web export | **Rejected after testing** | Pre-rendering runs in Node, where the session storage doesn't exist; the build crashed |
| Web build (2nd) | Single-page export, base URL taken from the deploy job | **Accepted** | Builds cleanly; works under the `/beer-chat/` path |
| Maps on web | Platform-specific `VenueMap.web.tsx` stub; web opens on the BC-11 venue list | **Accepted** | `react-native-maps` is native-only; the list fallback from M1 already covered the no-map case |
| Containers | Dockerize the deferred Socket.io presence server | **Rejected (scope)** | Not needed to meet the requirement and not doable safely in one night; the web app itself is the containerized service |
| Containers (2nd) | Multi-stage Dockerfile (Node build → nginx, 78 MB) + `docker compose up` | **Accepted** | One-command local setup, verified with a browser test |
| Coverage | Merge with coverage at 79.1 % | **Rejected by CI** | The 80 % gate failed the PR; a test for the web stub was written instead of lowering the threshold |
| Verification | — | **Edited** | Team required proof beyond "the page loads": a Maestro web flow signs in as the demo user and loads venues from the real backend, run against both the container and the public URL |

## Other notable accept / edit / reject decisions during the semester

- **Rejected and reverted:** an AI "simplification" refactor (−76 lines, intended as behavior-preserving) made the app feel worse in use; the team reverted the whole commit ("Revert \"Apply ponytail-review cuts…\"" in the history). Lesson: "behavior-preserving" claims need a run on the device, not just a passing type-check.
- **Found by human testing, fixed with AI:** turning visibility off didn't update the other phone. Two-device testing by a team member surfaced it; the AI diagnosed it as RLS silently dropping those realtime events and added a data-free broadcast (`BUGLOG.md`).
- **Missed by the AI, caught in human review:** the SEC-1 fix let a hidden pin still list a venue. A teammate's review found it; migration `…000010` closed it.
- **Edited constantly:** AI-written tests were adjusted when they didn't match reality (an async render API change, Jest mock-hoisting rules, a realtime race needing a short settle delay, Maestro flows that had to handle iOS system dialogs).

## What we'd keep / change
- Keep: test-first security fixes (failing test committed before the fix), and on-device verification of every AI change.
- Change: ask the AI for a threat model before writing access rules, not after — both SEC-1 issues were access-rule gaps.
