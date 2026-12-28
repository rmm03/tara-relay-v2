# Operations

How to release, watch, back up and recover the hosted app.

## Where things run

| Part | Where |
| --- | --- |
| Public site | Vercel project `tara-relay`, https://tara-relay-psi.vercel.app. Every merge to `main` publishes it. |
| Database, sign-in, photos | Supabase project `tara-relay` (London) |
| Sign-in email | Custom SMTP, set in Supabase under Authentication → Emails |
| Map, routes, places | Mapbox, with a public token |

## Release

1. Merge only when all GitHub checks pass.
2. If the change has a new migration, apply it **before** merging, and only if the live app still works with it. From `web/`, preview it, then apply it:

   ```sh
   pnpm exec supabase db push --dry-run --remote
   pnpm exec supabase db push --remote
   ```

3. Open the site, sign in, open a trip and check the map.

Never run `supabase config push` from `web/`. Its settings are for your computer and would replace the hosted ones. Never edit a migration that has been applied.

## Roll back

- **App:** in Vercel, open Deployments, pick the last good Production deployment and choose Instant Rollback. Then revert the change on `main`, or the next merge brings it back.
- **Database:** add a new migration that undoes the change. Do not delete migration files.

## Back up and restore

Check in Supabase, under Database → Backups, whether your plan includes automatic backups. The free plan has not included them. To take your own from `web/`:

```sh
pnpm exec supabase db dump --remote --data-only -s public,private,auth -f backup.sql
```

This file holds email addresses, chats and possibly live locations. Keep it encrypted, outside the repository, and delete old copies. **It does not include photo files.** Those need a separate copy from Storage.

To restore, create an empty project, apply the migrations, then load the file in one transaction with `psql --single-transaction -v ON_ERROR_STOP=1`. On 2026-12-25 this was rehearsed on a local database: 23 accounts, 17 trips and their records came back with matching counts. It has not been rehearsed on a hosted project.

## Watch

- Supabase → Logs shows sign-in, database and storage errors. Vercel → Logs shows hosting errors.
- The `site-check` workflow checks the website, notification settings, sign-in service and database four times an hour. GitHub emails the person who last changed its schedule when a run fails, and again for each failed run until it is fixed. To test the email: **Actions → site-check → Run workflow**, tick **Fail on purpose**.
  - It starts once it is on `main`. GitHub can start runs late, and turns the schedule off after 60 days without activity in a public repository. **Actions → site-check** then has a button to turn it on again.
  - It does not check that codes arrive by email, maps, voice, or delivery of a notification.
  - If the site address changes, change it there too.
- Do not add tools that record screens, URLs of Mapbox requests or message text. They would collect locations and private chats.

## Data kept

| Data | Kept until |
| --- | --- |
| Latest position | Sharing stops or expires. Hidden at once, then deleted from disk by a job every 10 minutes (migration `..700_maintenance`). |
| Trips, chat, wallet, photos | No automatic deletion |
| Accounts | The person deletes theirs under **My trips** (needs migration `..800_delete_account`). Shared expenses stay without the name. Backups made earlier still hold the person's data until you delete them. |

## If something leaks

- **Supabase secret key or database password:** rotate it in Supabase straight away.
- **SMTP key:** revoke it at the email provider and put a new one in Supabase.
- **Mapbox token:** it is public by design. Limit it to the site's address, and replace it if usage looks wrong.

## Convoy radio (LiveKit)

Off until all of these are done. Until then the button says "Voice not set up".

1. Create a project at LiveKit Cloud, or run your own LiveKit server.
2. In the Supabase dashboard, open **Vault** and add two secrets: `livekit_api_key` and `livekit_api_secret`. Never put them in Vercel or the code.
3. Check that migration `..900_voice` is applied. The hosted project has it.
4. Set `NEXT_PUBLIC_LIVEKIT_URL` (`wss://…`) in Vercel and publish again.

To test on Linux with a local Supabase running, run `sh tests/start-livekit.sh` in `web/`, then `TEST_LIVEKIT_URL=ws://127.0.0.1:7880 pnpm test:e2e:live voice`. GitHub does this for every pull request.

## Alert notifications

Work in Android, Mac and Windows browsers, and on iPhones once the site is added to the home screen. The Android app needs the extra steps below. **Not in the iPhone app yet**: that needs an Apple key. Off until all of these are done:

1. In `web/`, run `pnpm exec web-push generate-vapid-keys`.
2. In Vercel, set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_SITE_URL`, and `PUSH_SECRET` (at least 32 random characters). Publish again.
3. In Supabase Vault, add `push_url` (the site address plus `/api/push`) and `push_secret` (the same value as `PUSH_SECRET`).
4. Check that migration `..1000_push` is applied. The hosted project has it.

Changing the VAPID keys later turns notifications off for everyone until they turn them on again.

### In the Android app

The steps above come first. Then:

1. Check that migration `..1100_android_push` is applied, and that the site was published with this version.
2. In Vercel, set `FIREBASE_SERVICE_ACCOUNT` to the whole text of the private key file from Firebase (**Project settings → Service accounts**). Mark it sensitive, then publish again. Never put this file in the project.
3. Put `google-services.json` in `web/android/app/`. Git ignores it. Then build the app. A build without it hides notifications.

Google can read these notifications: the sender, the alert and the trip name. Browser notifications are encrypted all the way to the device.

If the private key leaks, delete it in Google Cloud under **IAM → Service accounts → Keys**, make a new one and replace it in Vercel.
