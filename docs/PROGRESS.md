# TaraRelay development handoff

## Status

| ID | State | What is missing |
| --- | --- | --- |
| M0 Demo and shell | Done | |
| M1 Identity and membership | Done locally | A hosted Supabase project |
| M2 Tracking | Works with real Mapbox and emulated GPS, not complete | A test on two real phones, which needs an HTTPS address |
| M3 Alerts and offline | Done locally | A hosted Supabase project |
| M4 Planning | Partly built | Nearby places. Stops, packing, voting and fuel work. |
| M5 Wallet | Built | Browser tests for custom splits and an excluded passenger. The rules have unit and database tests. |
| M6 Memories | Demo preview only | Photo storage |
| M7 Voice, push, AI model | Not started | LiveKit, Firebase and OpenAI accounts. Takumi answers four questions without a model. |
| M8 Hardening | Not started | |

"Done locally" means proven against a local Supabase, not a hosted one.

## 2026-12-25 · M2 live map · branch `feat/live-map`

**Completed.** The map, geocoding and directions now run against the real Mapbox service. The first run showed a blank map although nothing reported an error. Fixed:
- The map collapsed to zero height, because Mapbox's stylesheet overrode ours.
- Name labels ran off the phone's edges. Both maps now share `web/src/features/map/label-placement.ts`, which picks a free side for each label.
- The map did not recenter when its size changed, which could hide your car behind the desktop panel.
- The trip sheet covered Mapbox's logo and credits. Mapbox's terms require them to be visible.
- The route line covered place names.

**Tests, all passing.** `pnpm test` 125, `pnpm test:e2e` 59, `pnpm test:e2e:live` 5, plus one test against real Mapbox. That one plans Dagupan to Baguio (75 km), puts two drivers on it, checks the labels, credits and route line on screen, and checks that stopping removes the marker. It is skipped unless `TEST_MAPBOX_TOKEN` is set, so GitHub Actions does not run it.

**Not verified.** Real phones and real GPS. Mapbox failures such as a rejected token.

**Known limit.** A saved route cannot be planned again from the app.

**Next task: finish M2 on two phones.** Browsers share location only over HTTPS, so this needs a hosted Supabase project and an HTTPS preview of the app. Accept when both phones show both cars on the route, each with its own speed, and stopping sharing removes the marker on the other phone. Without those, take the M5 browser tests, then M6.

## 2026-12-25 · M0 to M3, parts of M4 and M5 · branch `feat/web-app`

**Completed.** The app in `web/`, all migrations, and the documents in this folder. `dist/` is unchanged.

**Tests run on macOS, Node 24, all passing.**

| Command | Result |
| --- | --- |
| `npm test` (prototype) | Fixture check and 5 tests |
| `pnpm lint`, `pnpm typecheck` | Clean |
| `pnpm test` | 120 tests, 42 of them on the database |
| `pnpm test:e2e` | 59 tests at 320×600, 360×720, 390×844, 430×932 and 1280×800 |
| `pnpm test:e2e:live` | 5 tests with up to three separately signed-in people |

The live tests cover joining, outsider access, edit conflicts, settlement, removal while connected, live speeds and gaps, denied permission, acknowledgement, signal loss, a failed offline SOS, stop sharing and end trip.

**Bugs the tests found, now fixed.**
- Private database helpers could be called by any signed-in user.
- Two drivers starting to share at the same moment deadlocked.
- A double-tapped alert could report an error although it was stored.
- A car label covered SOS on the smallest screen.
- An invite link was lost when a new member had to sign up first. GitHub Actions exposed this.

**Not verified.**
- Mapbox drawing, geocoding and directions. Done later, see above.
- Real phones: Android Chrome, iOS Safari, battery, lock screen, large system text. GPS was emulated.
- A hosted Supabase project, real email delivery, and the GitHub Actions workflow.

**Known limits.**
- Location updates stop when the phone locks. The sharing screen says so.
- `private.purge_expired_tracking()` is not scheduled. Expired positions are already unreadable.
- iOS needs a PNG home-screen icon. Only an SVG exists.
- The gap-alert distance and fuel inputs reset on reload.

**Configuration.** See `web/.env.example`. Hosted Supabase also needs its own SMTP sender and the sign-in template from `web/supabase/templates/`.

**Rollback.** Nothing is deployed. Demo mode needs no backend.

## Earlier · Prototype source export

- Baseline source is the complete static web app from revision `0b50326`. Treat `dist/` as editable source. Do not clean it or target it with a build that overwrites files.
- The demo runs on a local HTTP server with no third-party runtime dependencies. No database, provider credentials or migrations are needed for this phase.
- The eight gallery views are reachable. The source demo has working local state, changing sample speeds, trip editing, packing, votes, cost splitting, chat and recap previews. No real passenger or device data is required.
- Verified with Node 24 using `npm test`. The reference fixture and five automated tests passed. The suite checks each static file over HTTP and runs the demo script in a simulated DOM. It does not prove touch behavior or real service delivery.
- The existing demo has fixed sample participants, independent vote toggles, date-free stop times and illustrated map positions. The specification describes the desired behavior for the shared app, including single-choice voting, dated stops and consented tracking. Keep demo behavior distinct from production readiness.
- Next task for M0 is to isolate the sample clock and data adapter, add browser-level regression checks for the three smallest layouts, and verify the smallest touch controls. Track gaps here. For M1 introduce authenticated membership in an isolated development environment before sharing any location data.
- If moving to Next.js, build in a separate directory and preserve the static app as a reference. Choose framework versions after inspecting the target project. Keep secret keys server-side.
