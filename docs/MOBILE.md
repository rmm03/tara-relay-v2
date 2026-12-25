# Android and iOS apps

Both apps hold a bundled copy of the web app, wrapped with [Capacitor](https://capacitorjs.com). Edit the code in `web/src`; the projects in `web/android` and `web/ios` hold only settings, icons and permissions.

## What differs from the web

| | Web | Phone apps |
| --- | --- | --- |
| Location sharing | Pauses when the screen locks | Continues while locked. Stops if the app is closed. |
| Sending positions | Browser | The phone's own network code, because Android slows web pages after 5 minutes in the background |
| Invite links | This site | `NEXT_PUBLIC_SITE_URL`, which opens the website. In the app, type the code instead. |

`NEXT_PUBLIC_NATIVE=1` selects this build. `pnpm build:native` sets it.

## Build

Fill in `web/.env.local`, then in `web/`:

```bash
pnpm build:native
```

- **Android:** needs Android Studio. Run `pnpm exec cap open android`.
- **iPhone:** needs a Mac with Xcode. Run `pnpm exec cap open ios`, choose your team under Signing, then run it on your phone.

The Mapbox token must be a second one without a website restriction, because apps do not send a site address. The settings are baked in, so build again after changing them.

## Tests

The `mobile` workflow on GitHub runs for every pull request that changes `web/`:

- **Android:** builds the app, signs in on Android 14 and 16 emulators, shares a location, locks the phone for 6.5 minutes while Google Play services restarts every 30 seconds, and checks that positions never go stale. Then it stops sharing and checks that the position is gone.
- **iPhone:** builds the app, opens the demo on a simulator and takes a screenshot. It does not test location.

Known limit: Android's built-in browser (WebView) borrows fonts from Google Play services when the app opens. On the Android 14 emulator, with its 2023 WebView, Android can close the app if Play services restarts while it holds them. That is usually only in the first 30 seconds, but it happened once about 70 seconds after opening, so the Android 14 test fails now and then. Sharing then stops until the app is opened again, and the others see the position go stale. A blank page holds them too, so changing our pages will not help. The lasting fix is to send positions from a native Android service in its own process, which keeps going if the web part closes. The Android 15 and 16 emulators did not do this.

An emulator is not a phone. Battery savers on some Android brands close background apps. Test on real phones before relying on this.

## Before publishing to the stores

- Apple Developer and Google Play accounts, which are paid.
- Confirm the app id, `com.tararelay.app`. It cannot change after publishing.
- Signing keys. Keep them out of this repository.
- A privacy policy page. Both stores also ask why the app uses location in the background.
