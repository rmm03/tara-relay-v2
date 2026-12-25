# API

The app calls PostgreSQL functions through Supabase (`POST /rest/v1/rpc/<name>`) with the signed-in user's token. Arguments are prefixed with `p_`. Exact types are in the migrations. Client wrappers are `web/src/infrastructure/supabase/live-session.ts` and `account.ts`.

| Function | Who | Result |
| --- | --- | --- |
| `save_profile` | Signed in | Sets your display name |
| `create_trip` | Signed in | Trip id. Safe to replay with the same `p_request_id`. |
| `account_files` | Signed in | Photo files to delete before the account |
| `delete_account` | Signed in | Deletes the caller for good. Refused while any of those files exist. Safe to replay. |
| `join_trip(code)` | Signed in | `{ tripId }` or `{ error }` |
| `get_trip_snapshot(trip)` | Member | The whole trip, or null without access |
| `create_invite`, `revoke_invites` | Organizer | The code, once. A new code cancels the old one. |
| `remove_member` | Organizer | Ends their access and sharing, and cancels the invite |
| `set_member_role` | Owner | Setting `owner` hands the trip over |
| `leave_trip` | Member, not owner | |
| `end_trip(revision)` | Owner | Stops sharing, clears positions, cancels invites |
| `save_vehicle` | Member | Adds or updates your own vehicle |
| `set_convoy_role`, `set_route` | Organizer | |
| `start_sharing(hours)` | Member with a vehicle | New session `{ id, vehicleId, expiresAt }`, 1 to 24 hours |
| `publish_position` | Session's driver | Latest accepted sequence. Late and repeated samples are ignored. |
| `create_publish_token(session)` | Session's driver | A token for the Android service, shown once. A new one replaces it. |
| `publish_with_token` | Anyone holding the token, with no sign-in | As `publish_position`, for that session only. Takes the reading's age, not its time. Fails once sharing ends. |
| `stop_sharing` | Member | Clears your marker |
| `voice_token` | Member, trip not ended | A LiveKit pass for the trip's current radio room, valid 5 minutes to connect |
| `save_push_device`, `remove_push_device` | Signed in | Your own device only, ten at most |
| `send_message`, `ack_alert` | Member | Alerts composed over a minute ago are refused |
| `save_stop`, `remove_stop`, `save_packing_item`, `remove_packing_item` | Member | Saves return the new revision |
| `create_poll`, `cast_vote` | Member | One vote each, changeable |
| `close_poll` | Author or organizer | |
| `save_expense`, `void_expense` | Author or organizer | Shares must equal the amount |
| `record_settlement` | Payer | Does not move a balance |
| `confirm_settlement` | Recipient | Moves the balance |
| `add_photo` | Uploader | Adds an uploaded file to the album. Safe to replay. |
| `remove_photo` | Author or organizer | Works only after the file is deleted |

## Errors

Functions raise a stable code as the message. The client turns it into `AppError { code, message, retryable, requestId }` (`web/src/application/errors.ts`), which also holds the user-facing text. Unknown database errors become `UNKNOWN`, so internal details never reach the screen. Only `NETWORK` and `UNKNOWN` are retryable.

## Realtime

Private channel `trip:<id>`, event `changed`, payload `{ table }`. Joining requires current membership.

## Photo files

Upload, download and delete through Supabase Storage, bucket `trip-photos`, with the user's token. JPEG only, up to 5 MB. The app redraws each photo first, which removes location and camera details. The server does not check for them, so any other client must do the same.

## Mapbox

`planRoute` geocodes both ends and asks for driving directions. It runs only when an organizer presses **Plan route**. The result is stored on the trip and shared.

`mapboxPlaces` searches one category within 15 km. It runs only when someone presses a place type. Results are never stored. Errors never include the request address, because it holds the token and coordinates.

## Notifications

A saved alert makes the database call `POST /api/push` on the app's own site, with a shared secret. That route encrypts and sends the notification to each device. It holds the sender, the alert and the trip name, never a location, and is dropped after 5 minutes.
