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

- **Android:** builds the app, signs in on an emulator, shares a location, locks the phone, restarts Google Play services, then waits 6.5 minutes and checks that positions never go stale. Then it stops sharing and checks that the position is gone.
- **iPhone:** builds the app, opens the demo on a simulator and takes a screenshot. It does not test location.

An emulator is not a phone. Battery savers on some Android brands close background apps. Test on real phones before relying on this.

## Before publishing to the stores

- Apple Developer and Google Play accounts, which are paid.
- Confirm the app id, `com.tararelay.app`. It cannot change after publishing.
- Signing keys. Keep them out of this repository.
- A privacy policy page. Both stores also ask why the app uses location in the background.
