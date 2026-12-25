# Android and iOS apps

Both apps hold a bundled copy of the web app, wrapped with [Capacitor](https://capacitorjs.com). Edit the code in `web/src`; the projects in `web/android` and `web/ios` hold only settings, icons and permissions.

## What differs from the web

| | Web | Phone apps |
| --- | --- | --- |
| Location sharing | Pauses when the screen locks | Continues while locked. Stops if the app is closed. |
| Sending positions | Browser | Android: `SharingService`, in its own process. iPhone: the page, through the phone's own network code. |
| Invite links | This site | `NEXT_PUBLIC_SITE_URL`, which opens the website. In the app, type the code instead. |

On Android the page asks for permission and starts `SharingService.java`. The service holds a token from `create_publish_token` that can publish for that one sharing session, never the person's sign-in. It stops when the server says sharing ended, at the chosen time, or when the app is swiped away. Reopening the app reconnects to it. Keep its intervals the same as `DEFAULT_TRACKING_POLICY`. **The Android app needs migration `20261225000850_publish_token.sql`; the website and iPhone app do not.**

`NEXT_PUBLIC_NATIVE=1` selects this build. `pnpm build:native` sets it.

## Build

Fill in `web/.env.local`, then in `web/`:

```bash
pnpm build:native
```

- **Android:** needs Android Studio. Run `pnpm exec cap open android`.
- **iPhone:** needs a Mac with Xcode. Run `pnpm exec cap open ios`, choose your team under Signing, then run it on your phone.

The Mapbox token must be a second one without a website restriction, because apps do not send a site address. The settings are baked in, so build again after changing them.

## Test app

To put the Android app on a phone without Android Studio, start the `android-test-app` workflow on GitHub (**Actions → android-test-app → Run workflow**), then download `TaraRelay-test` from the finished run. It uses the real site's data.

It needs these repository secrets. Run the first two in the repository folder:

```bash
gh secret set GOOGLE_SERVICES_JSON -R rmm03/tara-relay-v2 < ~/Downloads/google-services.json
```

```bash
gh secret set -R rmm03/tara-relay-v2 -f web/.env.local
```

The second copies the Supabase address, publishable key and Mapbox token; `web/.env.local` must point at the hosted project and hold no private keys. `NEXT_PUBLIC_LIVEKIT_URL` is optional and turns on voice.

- **Anyone with a GitHub account can download it for 3 days**, because this repository is public. Everything inside is what a published app would also reveal.
- Each build is signed with a new test key, so uninstall the old one first.

## Tests

The `mobile` workflow on GitHub runs for every pull request that changes `web/`:

- **Android:** builds the app, signs in on Android 14 and 16 emulators, shares a location, locks the phone and closes the app's page process. For 6.5 minutes Google Play services restarts every 30 seconds, and positions must never go stale. Then it reopens the app, stops sharing and checks that the position is gone.
- **iPhone:** builds the app, opens the demo on a simulator and takes a screenshot. It does not test location.

Why the service exists: Android can close the page's process when Google Play services restarts, because Android's built-in browser (WebView) borrows fonts from Play services. It happened on the Android 14 emulator, even with a blank page. The page then stays closed until someone opens the app, but positions keep going.

An emulator is not a phone. Battery savers on some Android brands close background apps. Test on real phones before relying on this.

## Before publishing to the stores

- Apple Developer and Google Play accounts, which are paid.
- Confirm the app id, `com.tararelay.app`. It cannot change after publishing.
- Signing keys. Keep them out of this repository.
- A privacy policy page. Both stores also ask why the app uses location in the background.
