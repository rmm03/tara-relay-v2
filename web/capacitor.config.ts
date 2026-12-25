import type { CapacitorConfig } from '@capacitor/cli'

/** The phone apps bundle the exported web app. Build it with `pnpm build:native`, never by hand. */
const config: CapacitorConfig = {
  // Permanent once published to a store.
  appId: 'com.tararelay.app',
  appName: 'TaraRelay',
  webDir: 'out',
  android: {
    // Required by the location plugin: without it, updates stop after 5 minutes in the background.
    useLegacyBridge: true,
  },
  // Native logs would include every location reading.
  loggingBehavior: 'none',
}

export default config
