import { readPushSettings, sendAlert } from '@/server/send-alert'

// The .server suffix keeps this out of the phone apps, which have no server. See next.config.ts.
export const POST = (request: Request) => sendAlert(request, readPushSettings())
