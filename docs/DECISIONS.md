# Decisions

Newest first. Each entry says what would change it.

## 2026-12-25

1. **The browser talks to Supabase directly.** Access rules live in the database, so Next.js route handlers would only repeat them. Add handlers when a server secret is needed: OpenAI, LiveKit tokens, push.
2. **Writes go through database functions only.** One place to check identity, retries and conflicts, at the cost of more SQL.
3. **Realtime carries hints, not data.** Supabase checks channel access when someone joins, so a removed member could keep listening. A hint tells them nothing. The cost is a refetch per change, at most one a second per client. Revisit if large convoys make that expensive.
4. **Sign in with an emailed code.** No passwords to store, and it works when the email opens on another device.
5. **The invite code sits after `#` in the link.** Browsers do not send that part, so it stays out of server logs.
6. **Takumi uses plain functions, no model.** The four supported questions have exact answers. Add OpenAI when people ask things these cannot answer.
7. **Voice and push are visibly unavailable in live mode.** Each needs a service that is not set up. Faking them would break the safety rules.
8. **Libraries from the requested stack not installed yet:**

   | Library | Why not yet |
   | --- | --- |
   | Zustand, TanStack Query | `TripSession` with React's `useSyncExternalStore` covers shared and server state |
   | shadcn/ui | Five small components on native elements do the job. `<dialog>` already handles focus and Escape. |
   | Framer Motion | The only animation is one CSS rule |
   | LiveKit, Firebase, OpenAI | Their milestone (M7) has not started |

9. **TypeScript 6.0 and ESLint 9.** `typescript-eslint` does not support TypeScript 7 yet, and the Next.js lint preset was kept on ESLint 9 for the same caution.
10. **SOS carries no coordinates.** People who share location are already on the map. The dialog tells everyone else to say where they are.
11. **Content-Security-Policy allows inline scripts.** Next.js needs them for static pages. A nonce would force every page to render per request.

12. **Photos have no links.** The app downloads each file with the member's own access. A signed link would keep working after someone is removed. The cost is no shared caching.
13. **Recaps are not stored.** They are built on the device and sent from there, so there is no public page to protect or take down. People can include only their own photos.
14. **Places come from Mapbox, on request only.** The token was already there, and test searches around Baguio, Rosario and Sison returned real places. A search around the person sends a position rounded to about 100 m. Mapbox allows only temporary use of results, so a stop keeps just the name the person saves, without coordinates.
15. **Directions open in Google Maps.** The app shows the convoy; it is not turn-by-turn navigation.
16. **The phone apps wrap the web app with Capacitor.** One codebase serves all three platforms, and only location and two network requests are native. The app is bundled, not loaded from the site, so it opens offline.

## Phases and milestones

[TaraRelay.md](../TaraRelay.md) milestones are the ones tracked in PROGRESS.md.

| Requested phase | Milestones |
| --- | --- |
| 0 Prototype, 1 Foundation | M0, start of M1 |
| 2 Convoy management | M1 |
| 3 Real-time tracking | M2 |
| 4 Communication | M3, voice and push in M7 |
| 5 Travel management | M4 |
| 6 Financial management | M5 |
| 7 Advanced features | M6, M7, offline itinerary in M3 |
| 8 Production readiness | M8 |
