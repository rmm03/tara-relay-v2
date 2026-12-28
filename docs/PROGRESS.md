# TaraRelay development handoff

## Status

| ID | State | What is missing |
| --- | --- | --- |
| M0 Demo and shell | Done | |
| M1 Identity and membership | Done | Sign-in, joining and vehicles work on the hosted site. Removal, roles and end trip are proven locally. |
| M2 Tracking | Works on a real Android phone | Two drivers sharing at once on the hosted site. Any iPhone. |
| M3 Alerts and offline | Done locally | Alerts and acknowledgement work on the hosted site. SOS and the offline itinerary still need a check there. |
| M4 Planning | Done locally | A check on the hosted site. Tolls are the person's own estimate. |
| M5 Wallet | Done locally | A check on the hosted site |
| M6 Memories | Done locally | A check with real phone photos |
| M7 Voice, push, AI model | Voice and notifications work | An Apple key for notifications in the iPhone app, not built. An OpenAI key for the optional AI model, not built: Takumi answers four questions without one. |
| M8 Hardening | Partly done | Database backups (none exist), more phone brands, iPhone tests, store accounts and signing for the phone apps |

"Done locally" means proven against a local Supabase, not a hosted one. **Before real trips: set up backups, publish the privacy page, and try a short trip with two drivers.**

## 2026-12-28 · M8 site check · branch `feat/site-check`

**Completed.** A GitHub workflow checks the live website, notification settings, sign-in and database, and fails when one stops answering. No schema change.

**Tests.** Its script passed against the live site, and failed as it should with the site unreachable, the wrong page, the database unreachable, and a test alert.

**Not verified.** That GitHub's email arrives. Run the workflow with **Fail on purpose** after merging.

## 2026-12-28 · M2 and M7 phone test · hosted site

**Reported by the project owner, who ran the steps by hand.** All passed, with the Android test app on one phone and a browser on a second account:
- Location kept updating with the phone locked, for 10 minutes at home and on a 30-minute drive. Stopping removed the car from the other screen.
- An alert reached the locked phone with the app closed, and the acknowledgement came back. Browser notifications worked too.
- Voice worked in both directions.

**Not recorded.** Phone model, Android version, battery use and exact position ages. One phone does not cover other brands' battery savers.

**Not covered.** Two drivers sharing at once, iPhone, SOS, and wallet, planning and photos on the hosted site.

**Found.** `supabase backups list` shows no backups of the hosted database, and point-in-time recovery is off.

**Next task.** Try a trip with two drivers sharing at once. Backups and the privacy page are put off by the owner's choice on 2026-12-28; both come before inviting real people. For backups, accept when a backup of the hosted database exists and has been restored into an empty project with matching counts.

## 2026-12-26 · M7 Android notifications · branch `feat/android-push`

**Completed.** Alert notifications in the Android app through Firebase. The phone asks Firebase for nothing until someone turns them on. Setup is in [OPERATIONS.md](OPERATIONS.md).

**Tests.** The database rules, the Firebase request and the app's on, off and failure paths are tested with a stand-in for Firebase. **No real notification has been sent to the Android app.**

**Schema.** `..1100_android_push`. Applied to the hosted project on 2026-12-26, then the site was published. Voice, browser notifications and Firebase have their keys on the hosted site. None of the three has been tried there by people yet.

**Next task.** Install the app from the `android-test-app` workflow ([MOBILE.md](MOBILE.md)), turn notifications on on a real phone, close the app, and send an alert from another account. Accept when it arrives with the sender, alert and trip name.

## 2026-12-25 · M7 and M8 · branches `feat/mobile-apps`, `feat/voice`, `feat/push`

**Completed.** Android and iOS apps with location sharing while locked ([MOBILE.md](MOBILE.md)). Convoy radio over LiveKit. Browser notifications for alerts. Setup for the last two is in [OPERATIONS.md](OPERATIONS.md); until then the app says voice is not set up and hides notifications.

**Tests, on GitHub.** The Android app shared a location on Android 14 and 16 emulators, locked for 6.5 minutes with the app's page closed on purpose and Google Play services restarted 13 times. The oldest position seen was 16 seconds old. The reopened app found the service still sharing and stopped it. The iPhone app was only built and opened in the simulator. Three people on the radio heard real sound only while the button was held, and a removed person heard nothing. Notifications are tested up to the browser's push service.

**Schema.** `..850_publish_token`, `..900_voice`, `..1000_push`. All applied to the hosted project on 2026-12-26. Voice and notifications stay off until their keys are set.

**Not verified.** Anything on a real phone: location with battery savers on, iPhone location at all, sound through a phone speaker, and delivery of a notification.

**Next task.** The two-phone test for M2, then install the Android test build on a real phone, share a location, lock it for 30 minutes and watch from another phone. Accept when the position never goes stale while moving.

## 2026-12-25 · M8 account deletion · branch `feat/delete-account`

**Completed.** **My trips → Delete my account** removes the sign-in, name, messages, photos, vehicles and location. Expenses and payments stay as "Deleted member", so nobody's balance changes. Owned trips pass to an organizer, or to whoever joined first. Trips with nobody else on them are deleted.

**Tests.** 7 new database tests, plus a browser test with two people against a local Supabase: photo upload, a lost reply, retry, handover, and an old token that opens nothing.

**Schema.** New `20261225000800_delete_account.sql`. Applied to the hosted project on 2026-12-26, before merging. It also lets people see and delete files they uploaded after leaving a trip.

**Known limit.** Names typed by others into messages, stops or expense titles are not changed.

## 2026-12-25 · M4 and M8 · branch `feat/production-readiness`

**Completed.**
- Find a stop: real fuel, food, coffee and repair places near any stop, both ends of the trip, or your location. Choosing one fills in the stop form. Nothing is added until you save.
- Nearby help in the safety center: hospitals, police and car repair. It tells people to call 911 first.
- Organizers can plan the route again and correct either end.
- The screen stays on while this device shares its location, where the browser allows it.
- A crash screen that says sharing has paused. Home-screen icons for iPhone and Android.
- Fixed two problems for screen readers: the trip summary's structure and the vehicle markers' names.
- [OPERATIONS.md](OPERATIONS.md): release, rollback, backup, monitoring and retention.

**Tests, all passing.** `pnpm test` 141, `pnpm test:e2e` 67, `pnpm test:e2e:live` 7, plus 2 against real Mapbox. New: every screen and the main dialogs pass automated WCAG AA checks in light and dark. A backup was restored to a wiped local database with matching counts. `pnpm audit --prod` found nothing.

**Schema.** New `20261225000700_maintenance.sql` schedules `private.purge_expired_tracking()`. Applied to the hosted project on 2026-12-25.

**Hosted setup.**
- The public site, https://tara-relay-psi.vercel.app, runs in **live** mode against the hosted Supabase project `tara-relay`. The owner chose this for the phone test. The sample trip is at `/demo`.
- Every merge to `main` publishes it. Get the owner's approval before merging.
- The project is in London (`eu-west-2`). Consider Singapore before inviting real users, because a region cannot be changed later.
- The first eight migrations are applied. Every table has row-level security and no direct write access, signed-out requests are refused, and the photo bucket is private.
- Emailed codes work for new and returning people. Two people joined one trip and each added a vehicle.
- Not verified there: location sharing, alerts, photos, wallet, realtime and the map.

**Known limits.**
- Mapbox lists no public restrooms in the Philippines, so there is no restroom search. Some places are missing or in the wrong category.
- Automated accessibility checks do not replace testing with a real screen reader.
- The crash screen and the screen lock have not been tried on a real phone.

**Next task.** Run the two-phone test for M2. Accept when both phones show both cars, each with its own speed, an alert is acknowledged, and stopping sharing removes the marker on the other phone. Also limit the Mapbox token to the site's address.

## 2026-12-25 · M5 and M6 · branch `feat/memories`

**Completed.**
- Wallet: live browser tests for custom splits, an excluded passenger, a lost reply, edits and a departed member. They found no bugs in the app.
- Memories: private trip album, optional captions and places, a timeline of visited stops and photos, and a recap. The recap starts with only the trip's plan and vehicle count. People pick the stops, total and their own photos, see a preview, then share from their phone or copy the text.

**Tests, all passing.** `pnpm test` 135 (50 on the database), `pnpm test:e2e` 60, `pnpm test:e2e:live` 7. The album test checks the stored file: location data is gone, outsiders and public links are refused, and removing a member or a photo ends access at once.

**Schema.** New `20261225000550_photos.sql`, and `..600_sync.sql` now includes photos. Nothing hosted uses these yet, so the existing file was edited. If you have a local database, run `pnpm exec supabase db reset`. This deletes its local test data.

**Not verified.** Real phone photos, including iPhone HEIC files, and the phone's own share menu. A photo the browser cannot read is refused with a message.

**Known limits.**
- Someone who leaves keeps their photos in the album. An organizer can remove them.
- An upload that is never finished stays in storage, visible only to its uploader. Nothing cleans these up yet. They count toward the limit of 200 per person per trip.
- The timeline shows when a stop was planned, because actual visit times are not recorded.

**Next task.** Finish M2 on two phones (see below), which needs hosted Supabase and an HTTPS preview. M4's nearby places can be built without them, using the Mapbox token.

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

**Next task: finish M2 on two phones.** Browsers share location only over HTTPS, so this needs a hosted Supabase project and an HTTPS preview of the app. Accept when both phones show both cars on the route, each with its own speed, and stopping sharing removes the marker on the other phone.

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
