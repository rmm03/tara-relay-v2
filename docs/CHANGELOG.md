# Changelog

## Unreleased

### Added
- Production web app in `web/`: demo trip, sign-in, trips, invitations, roles, location sharing, chat, alerts, SOS to the group, itinerary, packing, voting, shared wallet, offline itinerary, dark mode.
- Database schema, access policies and operations for Supabase.
- Unit, database, browser and multi-user tests, plus a GitHub Actions workflow.
- A check of the live site and database four times an hour.

- Private trip album, travel timeline and a recap that includes only what you pick.
- Find real fuel, food, coffee and repair stops, and nearby hospitals and police.
- Plan a saved route again. The screen stays on while sharing. A recovery screen after a crash. Home-screen icons.

- Alert notifications in the browser while the app is closed, and in the Android app once Firebase is set up.
- Convoy radio: hold to talk with everyone on the trip. Needs a LiveKit server.
- Android and iOS apps that keep sharing your location while the phone is locked. Not in the stores yet.
- Delete your own account. Shared expenses stay, without your name.

### Changed from the prototype
- One vote per person, stops with dates, expenses split among chosen people, and settlement that needs confirmation.
- The sample GCash and Maya QR codes are gone. People record payments made elsewhere.

### Fixed
- An invite link keeps its code while a new member signs up, and works in a tab that already has the app open.
- Screen readers can read the trip summary, and vehicle markers are announced as they are labelled.
- `pnpm build` no longer fails after `pnpm dev` has run.

- The live map draws on real Mapbox data. It was blank before.
- Map labels stay on screen and off other cars and controls, and the map recenters when its size changes.

### Unchanged
- The prototype in `dist/`.
