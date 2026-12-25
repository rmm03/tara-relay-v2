# TaraRelay development handoff

## Prototype source export · M0 in progress

- Baseline source is the complete static web app from revision `0b50326`. Treat `dist/` as editable source. Do not clean it or target it with a build that overwrites files.
- The demo runs on a local HTTP server with no third-party runtime dependencies. No database, provider credentials or migrations are needed for this phase.
- The eight gallery views are reachable. The source demo has working local state, changing sample speeds, trip editing, packing, votes, cost splitting, chat and recap previews. No real passenger or device data is required.
- Verified with Node 24 using `npm test`. The reference fixture and five automated tests passed. The suite checks each static file over HTTP and runs the demo script in a simulated DOM. It does not prove touch behavior or real service delivery.
- The existing demo has fixed sample participants, independent vote toggles, date-free stop times and illustrated map positions. The specification describes the desired behavior for the shared app, including single-choice voting, dated stops and consented tracking. Keep demo behavior distinct from production readiness.
- Next task for M0 is to isolate the sample clock and data adapter, add browser-level regression checks for the three smallest layouts, and verify the smallest touch controls. Track gaps here. For M1 introduce authenticated membership in an isolated development environment before sharing any location data.
- If moving to Next.js, build in a separate directory and preserve the static app as a reference. Choose framework versions after inspecting the target project. Keep secret keys server-side.
