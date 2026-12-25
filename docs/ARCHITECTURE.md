# Architecture and engineering rules

This is the one place for shared engineering rules. `CLAUDE.md` and `AGENTS.md` both point here. Product behavior lives in [TaraRelay.md](../TaraRelay.md).

## Layout

| Path | What it is |
| --- | --- |
| `dist/` | The original prototype. Kept for comparison. Do not edit it for new work or delete it as build output. |
| `reference/` | Baguio fixture with expected values. |
| `web/` | The production app (Next.js, strict TypeScript, Tailwind). |
| `web/supabase/migrations/` | Schema, access policies and operations. |

## Layers in `web/src`

Dependencies point inward. ESLint enforces this (`web/eslint.config.mjs`).

| Layer | Holds | May import |
| --- | --- | --- |
| `domain/` | Pure rules: freshness, gaps, route progress, money, schedule, fuel, assistant answers | Only itself |
| `application/` | Contracts (`TripSession`, `Account`, `LocationSource`), error codes, the location publisher | `domain` |
| `infrastructure/` | Demo, Supabase, Mapbox and device adapters | `application`, `domain` |
| `features/`, `components/`, `app/` | UI, by feature | Everything above |

`TripSession` is the central contract. The demo and Supabase adapters both implement it, so screens do not care where data comes from. `session.mode` is only used to label the demo and explain features that are missing.

## How live data flows

1. The client reads a whole trip with one call, `get_trip_snapshot`. Row-level security filters it.
2. Any change sends a realtime hint naming the table, never the data. The client refetches at most once a second. A 20-second poll covers missed hints.
3. Writes call one database function each. The action resolves once the refetched snapshot shows the result.
4. Data age uses the server's clock, so a phone with a wrong clock does not show old positions as live.

## Rules

- Keep it simple. Add an abstraction, dependency or folder when working code needs it, not before.
- One source of truth. Business rules go in `domain/`; what must be enforced goes in the database as well.
- Never show simulated or stale data as real. A missing value is a dash or a reason, not a guess.
- Money is integer centavos. Times are UTC, shown in the trip's zone.
- Anything a person can retry needs a client-generated id that is reused on retry.
- Nothing urgent is sent automatically after a reconnect.
- Never log coordinates, invite codes, emails or payment details.
- Functions that change a trip's lifecycle, roles or membership call `private.lock_trip` first. See [DATABASE.md](DATABASE.md).
- Button colors come from `variant`, not from extra color classes.
- A feature is done when its tests pass and `docs/PROGRESS.md` says what was not verified.

## Tests

| Command (in `web/`) | Covers | Needs |
| --- | --- | --- |
| `pnpm lint`, `pnpm typecheck` | Style, layer boundaries, types | Nothing |
| `pnpm test` | Domain, adapters, and every database function and policy on in-process PostgreSQL | Nothing |
| `pnpm test:e2e` | Demo flows, five screen sizes, offline use | Chromium |
| `pnpm test:e2e:live` | Separate signed-in people sharing a trip, and concurrent requests | Docker, `pnpm db:start` |
| `TEST_MAPBOX_TOKEN=pk.… pnpm test:e2e:live mapbox` | The real map and route planning. Look at the screenshots in `test-results/` too. | The above, and a Mapbox public token |

The in-process database has one connection, so it cannot show locking problems. Put those in `tests/e2e/live/concurrency.spec.ts`.
