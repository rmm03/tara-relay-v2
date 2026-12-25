# Database

PostgreSQL on Supabase. Migrations are in `web/supabase/migrations/`, applied in filename order. Those up to `..1000_push` are applied to the hosted project, so **never edit them again**. Every change needs a new file.

## Access model

- Signed-in members can **read** rows of trips they currently belong to. Row-level security checks this on every table.
- Nobody can write to tables directly. Every write goes through a `security definer` function that takes identity from `auth.uid()`.
- Helpers and history live in the `private` schema, which the API does not expose.
- `trip_invites` has no read policy. Only a SHA-256 digest of each code is stored.
- An unknown trip and someone else's trip give the same `NOT_FOUND`.

| Role | Can |
| --- | --- |
| Owner (one per trip) | Everything below, plus change roles, hand over and end the trip |
| Organizer | Invite, remove members, assign convoy roles, set the route, edit any expense |
| Member | Plan, chat, vote, add expenses, publish their own vehicle's location |

Leader and sweeper are driving roles on `vehicles` and give no extra access.

## Tables

| Migration | Tables | Notes |
| --- | --- | --- |
| `..100_trips` | `profiles`, `trips`, `trip_members`, `trip_invites`, `vehicles` | Leaving sets `removed_at`, so past expenses keep a name |
| `..200_tracking` | `sharing_sessions`, `vehicle_positions` | One latest fix per vehicle. No movement history. |
| `..300_messages` | `messages`, `acknowledgements` | Client-generated ids |
| `..400_planning` | `stops`, `packing_items`, `polls`, `poll_options`, `votes` | Revisions detect conflicting edits |
| `..500_wallet` | `expenses`, `expense_shares`, `settlements`, `private.expense_history` | Centavos. Every replaced version is archived. |
| `..550_photos` | `photos` | Files are in the private `trip-photos` bucket as `<trip>/<photo>.jpg` |
| `..600_sync` | None | Snapshot function and realtime hints |
| `..700_maintenance` | None | Cleanup jobs, run by `pg_cron` |
| `..800_delete_account` | None | A null `trip_members.user_id` means the account was deleted. |
| `..850_publish_token` | `private.publish_tokens` | Digest of the one token the Android service may publish with, per sharing session. |
| `..900_voice` | None | Signs radio passes with keys from Supabase Vault. |
| `..1000_push` | `push_devices` | Addresses for notifications. Nobody can read them through the API. |
| `..1100_android_push` | None | Lets `push_devices` hold Firebase tokens for the Android app. **Not applied to the hosted project yet.** |

Trip-owned rows use composite foreign keys such as `(trip_id, member_id)`, so a row cannot point into another trip.

## Rules worth knowing

- **Location expiry is in the read policy.** An expired position is unreadable even if no cleanup job runs. `private.purge_expired_tracking()` deletes expired rows from disk every 10 minutes.
- **Locking.** `require_open_trip` takes a shared lock on the trip. A function that also updates the trip, roles or membership must call `private.lock_trip` first, or two simultaneous callers deadlock.
- **Retries.** Creates use client ids. Edits store `last_request_id`, so replaying a saved edit succeeds instead of reporting a conflict.
- **`join_trip` returns its error** instead of raising it. Raising would roll back the failed-attempt row used for rate limiting (8 failures in 10 minutes).
- **New functions need an explicit grant.** Default execute rights are revoked, both globally and for `public`.
- **Photos are checked on every read.** A file is visible to current members once it is in the album, and to its uploader before that. Do not create signed links: they keep working after someone is removed. The client deletes the file first, and `remove_photo` refuses while it still exists.
- **Deleting an account** removes the person but keeps their member row as "Deleted member", so expenses still add up. A new table that names a member must be handled in `delete_account`, both for the person and for trips that nobody else is on.
- **The radio room changes when anyone leaves.** LiveKit does not disconnect a removed person, so the others move to a new room instead.
- **PostGIS is not enabled.** Nothing needs a spatial query. Mapbox answers nearby-place searches.
