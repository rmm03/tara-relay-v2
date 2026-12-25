# Changelog

## Unreleased

### Added
- Production web app in `web/`: demo trip, sign-in, trips, invitations, roles, location sharing, chat, alerts, SOS to the group, itinerary, packing, voting, shared wallet, offline itinerary, dark mode.
- Database schema, access policies and operations for Supabase.
- Unit, database, browser and multi-user tests, plus a GitHub Actions workflow.

### Changed from the prototype
- One vote per person, stops with dates, expenses split among chosen people, and settlement that needs confirmation.
- The sample GCash and Maya QR codes are gone. People record payments made elsewhere.

### Unchanged
- The prototype in `dist/`.
