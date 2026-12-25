# TaraRelay | Development guide for Claude Code and Codex

**Travel together. Stay connected.** Build a mobile-first web app for Philippine road trips. The first useful release lets a group join one trip, find its vehicles on a map, request a stop and see who acknowledged it.

This is the shared implementation brief. The existing UI is a prototype. Architecture choices, timeouts and thresholds below are proposed defaults. Where the repository already has working equivalents, adapt them and record the decision.

## 1. Start here

**Source edition.** See [README.md](README.md) for the runnable prototype. Use `npm run dev` and `npm test` in this ZIP. The pnpm scripts later in this guide are targets for a future framework build. Keep the supplied static source in `dist/`.

**Single file.** Put `TaraRelay.md` at the repository root. Open that folder in either coding tool and paste the start prompt below. You can also attach the file directly to a coding session.

**Development kit.** The source ZIP includes the runnable app, local development tools, `AGENTS.md` for Codex, `CLAUDE.md` for Claude Code, six original vehicle icons, a Baguio fixture and a small fixture check. In an empty project, extract it at the repository root. In an existing project, unpack separately and merge the short instructions into the existing files so local rules survive. Keep the specification in this one file.

### Start prompt

> Read TaraRelay.md and the applicable repository instructions. Inspect the code, current changes and any docs/PROGRESS.md. Start with the first incomplete milestone, normally M0. Implement its complete user flow, run the checks you can and record results. Work in the repository, preserve unrelated work and explain any dependencies you cannot verify. Do not stop after writing a plan. Do not deploy or modify a production database as part of this task.

### Continue prompt

> Read TaraRelay.md and docs/PROGRESS.md. Verify the last handoff against the current branch. Complete the next unfinished milestone, add regression tests, update the handoff and tell me the exact command or action for trying the result locally.

### Review prompt

> Review changes against the current milestone in TaraRelay.md. Look for cross-trip data access, stale GPS displayed as live, incorrect splits, duplicate actions after retries and mobile layout regressions. Report findings with file locations, reproduce them where possible and distinguish verified issues from open questions.

**Working agreement.** If the user requests a specific feature, work on it and its prerequisites. Otherwise implement one milestone per start or continue request. When asked to build the full product, continue through all unblocked milestones. Have one writer per branch or use separate worktrees. Never discard unrelated changes. Keep credentials, personal locations and real contact details out of fixtures, screenshots and commits.

## 2. What exists and what to preserve

Reference the [interactive prototype](https://tararelay-convoy.beyondai-6262.chatgpt.site) and [mobile gallery](https://tararelay-convoy.beyondai-6262.chatgpt.site/screens.html) if accessible. Both are private. The guide and sample below are sufficient to start without access. The optional 33-second `TaraRelay.mp4` illustrates the interaction sequence.

| Area | Current prototype | Production work |
| --- | --- | --- |
| UI | Static HTML, CSS, JS and five responsive tabs | Preserve the flows and visual hierarchy. Add loading, empty, denied, error and retry states. |
| Trip state | Browser storage under `tararelay-ui-v2`, local trip codes and same-browser updates | Authenticated membership, valid invitations, shared records and offline reconciliation |
| Map | Illustrated SVG, sample landmarks, fixed car positions, simulated changing speeds and ETAs | Map provider, routed geometry, permissioned location updates, freshness and gap detection |
| Trip tools | Local stops, countdown, packing, voting, fuel estimate, photo preview and itinerary export | Shared edits, private media, conflict handling and a real offline itinerary |
| Wallet | Local equal or custom splits, fixed demo participants, sample QR codes | Participant-based ledger, confirmations and optional supported payment handoff |
| Connect and safety | Local messages, simulated radio, SOS preview, sample nearby places and preset Takumi replies | Acknowledged messaging, opt-in audio, verified place results and contextual assistance |

If the prototype source is present, inspect `dist/index.html`, `app.css`, `app.js`, `map.js`, `icons.js` and `screens.html` under its static output directory. The reference revision is `0b50326`. Check whether `dist/` is hand-authored or generated before editing. Preserve the original demo for comparison and retain relevant license notices when reusing assets. Never import the prototype's local data into real accounts automatically.

## 3. Mobile experience

**Primary interaction.** Open Map for an active trip. With no active trip, open Home with Create trip and Join trip. A new visitor can try the explicitly labeled demo without permissions, keys or sign-in. Switching trips tears down old subscriptions and clears location markers before rendering the next group.

| Destination | UI and actions | Acceptance check |
| --- | --- | --- |
| Home | Trip card, next stop, progress, convoy roster, invite, expenses, memories, safety and Takumi | Completing a stop advances the next-stop card. A new empty trip shows no sample costs. |
| Map | Route, individually rotated car icons, name and km/h labels, layer switch, recenter, SOS and Takumi | Tap a car to see its model, role, data age, gap and ETA. Manual panning suspends auto-follow until recentered. |
| Trip | Itinerary, Packing, Vote and Memories. Include departure countdown, stop suggestions, fuel and toll estimates. | Adding a stop updates the itinerary. A vote can be changed. A packed item updates the count. |
| Wallet | Total, personal share, balances, expenses, category totals and settlement | Editing an expense recalculates every affected balance. A failed write can be retried without double charging. |
| Connect | Chat, hold-to-talk, quick alerts, hands-free options, invitations, assistant and safety | Differentiate pending, received by server, acknowledged and failed. Disable unavailable features with a reason. |

### Layout and visual rules

- Use Inter with a system sans-serif fallback and consistent line icons. Use white surfaces, ink `#182037`, secondary text `#68738A`, blue `#315AF3`, pale blue `#EEF3FF`, dividers `#E8EBF2` and page background `#F5F7FC`. Use red for urgent actions.
- Start with 16 px body text, 14 px labels, 22–28 px headings, 16–20 px gutters and 14–24 px corner radii. Give primary touch controls at least 44 × 44 CSS pixels. Support keyboard focus, accessible names, reduced motion and text scaling.
- At phone widths, use a compact header with logo, notifications and avatar. Fix five tabs at the bottom in the table order. Respect safe areas, dynamic viewport height and the keyboard. Keep the map as the largest visible surface.
- The collapsed trip sheet shows name, trip state, arrival, remaining time, vehicle count, Hold to talk and Alerts. Expand by drag or button. Show speed, role and distance per row. Reverse or offset a label when it would cover another marker, SOS or the sheet. Keep a tappable list alternative.
- Above 800 px, move navigation into the header and use a floating left panel. Check 320 × 600, 360 × 720, 390 × 844, 430 × 932 and desktop. Test long names and large text. Avoid full-screen blocking prompts during travel.
- Format money in PHP, speed in km/h and distance in m or km. Default to English and Asia/Manila. Store timestamps in UTC and keep the trip's IANA timezone. Require a date for each scheduled stop so overnight trips sort correctly.

## 4. Proposed architecture

For a new repository use Next.js App Router, strict TypeScript, Tailwind CSS, Supabase Auth, PostgreSQL with PostGIS, Supabase Realtime, private object storage and Mapbox GL JS with a directions adapter. Use a responsive installable PWA for foreground use. Keep native background tracking, audio and push adapters separate. A web build alone must not be advertised as reliable locked-screen tracking.

Prefer the existing package manager and lockfile. For an empty folder use pnpm and a supported Node LTS. Pin versions and commit the lockfile. Choose compatible versions using the current project docs. Never scaffold over an occupied repository. A static-only host can serve the demo. Deploy server routes to a compatible runtime before enabling shared features.

| Suggested path | Responsibility |
| --- | --- |
| `src/app/` | Routes, layouts, auth callbacks and server endpoints |
| `src/features/{convoy,trips,wallet,connect,memories,assistant}/` | Feature UI and use cases |
| `src/domain/` | Pure speed, route progress, alert, time, fuel and money functions |
| `src/adapters/{demo,supabase,map,location,voice,ai}/` | Provider implementations behind typed interfaces |
| `src/components/` | App shell, bottom sheet, forms, buttons, markers and accessible statuses |
| `supabase/migrations/` and `supabase/tests/` | Forward migrations, access policies, constraints and isolation tests |
| `tests/e2e/` and `tests/fixtures/` | Browser flows, independent users, mock GPS and deterministic clocks |
| `docs/PROGRESS.md` | Shared handoff with evidence for the next agent |

Keep demo and live adapters mutually exclusive. Suggested environment keys for a fresh setup follow. Commit only placeholder examples. Load only integrations enabled for the current mode.

```dotenv
NEXT_PUBLIC_APP_MODE=demo
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_MAPBOX_TOKEN=
OPENAI_API_KEY=
```

Use a browser-scoped, restricted public map token. Keep all privileged provider keys server-side. Prefer user-scoped database calls. Live mode with incomplete configuration should show an actionable setup error. Do not silently substitute fake locations, successful payments, chat delivery or generated replies.

## 5. Build sequence and release gates

Treat these as unchecked until supported by test evidence. The **first shared pilot** requires M0–M3. The full target includes M4–M8.

| ID | Implement | Evidence needed to mark complete |
| --- | --- | --- |
| M0 | Inspect repo, establish scripts, build the shell, isolated demo, Baguio map, expandable sheet and clickable tabs. Use vehicle assets when present. | Cold start with no keys, no external API traffic, five working tabs, changing independent speeds, responsive screenshots and fixture tests. |
| M1 | Sign in, create trip, join by code or QR, add vehicle, assign roles, leave, remove member and end trip. | Two independent sessions join. An outsider cannot read or change trip data. A revoked invite fails. A new trip contains only real members. |
| M2 | Integrate foreground GPS, map, route, ETA, gaps, reconnect, sharing controls and expiration. | Two clients see distinct positions. Simulate denied permission, delayed samples and network loss. Confirm stop-sharing and end-trip behavior on both clients. |
| M3 | Add trip chat, seven quick alerts, acknowledgement, safety center, SOS confirmation and offline itinerary. | Retry produces one alert. Offline SOS shows an explicit failure. Acknowledgement appears on the sender's device. Saved itinerary opens offline. |
| M4 | Shared stops, multi-day scheduling, voting, assignments, packing, nearby suggestions, fuel and toll planning. | Test timezone rollover, simultaneous edits, vote changes, zero efficiency and unavailable place results. |
| M5 | Participant-based expense ledger, equal and custom splits, balance calculation and manual settlement. | Verify the sample ledger, uneven cents, refunds or reversals, retry, excluded passenger and changed membership. |
| M6 | Private album, location tags by choice, timeline, visited stops, travel totals and shareable recap. | Only authorized users can fetch media. Preview the recap before sharing. Removing a photo invalidates future reads. |
| M7 | Takumi with read-only trip tools, push-to-talk audio and optional notification delivery. | Test microphone denial, cancel, release, disconnection, unauthorized queries and unavailable providers. Distinguish real audio from preview. |
| M8 | Harden installability, battery use, recovery, accessibility, retention and deployment. Add a native companion if background tracking is required. | Record device tests, staging smoke tests, recovery drill, known limitations and rollback instructions. |

### First implementation task

1. Inspect the branch, package scripts and output directory. Run the baseline checks. Record existing failures separately.
2. Mount a demo trip using the fixture in section 9. Implement the navigation shell and Map first. Read each marker's speed from its own sample. Put the clock and sample source behind replaceable interfaces.
3. Wire vehicle detail, recenter, expandable sheet, a fuel alert posted to local demo chat, packing toggle, poll and wallet summary. Keep unavailable provider actions labeled as previews.
4. Add tests for the reference values, page navigation and smallest supported screen. Verify no caption or marker overlaps a safety control. Capture how to reproduce it locally.
5. Update the handoff. The next milestone starts with identity and membership before publishing any device locations.

## 6. Shared data and access

Use stable IDs and foreign keys. Scope trip-owned rows by `trip_id`. Use composite references where necessary so that a participant, vehicle or expense cannot reference another trip. Use server timestamps and a revision number for editable records. Model people separately from vehicles so passengers can split expenses without sharing GPS.

| Records | Minimum fields and rules |
| --- | --- |
| `profiles`, `trips` | Display name, owner, name, timezone, departure, origin, destination, lifecycle, sharing expiry and route revision |
| `trip_members`, `invites` | Unique trip/user pair, role, joined and removed times. Store invite digest, expiry, use limit and revocation. Consume atomically. |
| `vehicles`, `sharing_sessions` | Driver, model, icon, convoy role, active publisher, started, paused, ended and expiry. At most one active leader and sweeper per trip. |
| `vehicle_positions` | One latest authorized fix per vehicle with session, sequence, position, accuracy, heading, speed, captured and received times. No raw movement history by default. |
| `stops`, `packing_items`, `polls`, `poll_options`, `votes` | Ordered stops with actual visit status, assignments, close time and one mutable vote per member per single-choice poll |
| `messages`, `alerts`, `acknowledgements` | Author, event type, text, client event ID, timestamp, expiry and unique alert/member receipt |
| `expenses`, `expense_shares`, `settlements` | Payer, amount in integer centavos, currency, category, per-member allocation, settlement parties, status and reversal reference |
| `media`, `recaps` | Owner, private object key, optional place, caption, timestamp and explicit sharing scope |

**Access model.** The owner or organizer manages membership, invitations, convoy assignments and trip lifecycle. A leader or sweeper is a driving role without administrative privileges. Members may edit their own contributions and assigned items. A driver may publish only for their own active vehicle and sharing session. A passenger can browse, chat and vote without granting location permission. Members can leave. Transfer ownership or end the trip before the sole owner leaves.

Enable row-level security for exposed trip tables and private storage policies. Validate membership on reads, writes and subscriptions. Use private realtime channels with authorization or filtered database changes. On removal, revoke future reads and delivery, close or rotate affected channels and test with a previously connected client. A hidden UI control is insufficient enforcement. Keep invite codes out of analytics and logs. Rate-limit redemption and expire or revoke unused links.

### Operation contracts

Implement equivalent typed operations using existing server routes or database functions. Derive identity from the authenticated session. Validate payloads at the boundary. Persist critical events before acknowledging them. Generate a stable client request ID per mutation and reuse it on retries. A replay returns the original result without applying the mutation twice.

| Operation | Inputs | Result and failure case |
| --- | --- | --- |
| `createTrip`, `joinTrip` | Trip details or invite token | Create owner membership transactionally or return existing membership on duplicate join. Decline invalid codes without revealing trip details. |
| `startSharing`, `publishPosition`, `stopSharing` | Vehicle ID, granted consent, then session ID and ordered fix | Return accepted sequence. Reject inactive membership, stale session, duplicate sequence and expired trip. |
| `sendAlert`, `ackAlert` | Trip ID, alert kind, event ID and optional consented location | Durable alert plus individual acknowledgements. Reject cross-trip receipts. |
| `saveStop`, `assignItem`, `castVote` | Record ID, validated fields, expected revision | Return new revision or a conflict for reload and review. Reject closed polls. |
| `saveExpense`, `confirmSettlement` | Payer, participants, amounts, currency and client request ID | Commit all shares together. Reject inconsistent totals. Apply a confirmed settlement once. |
| `endTrip` | Trip ID and expected revision | End publishing, close sharing sessions, revoke invites and remove current fixes. Preserve permitted trip records for recap. |

Use a consistent error shape such as `{ code, message, retryable, requestId }`. Reconnect by refreshing membership and the latest snapshot, then reconcile newer events by sequence or revision. Never trust a client-supplied user ID as proof of identity.

## 7. Convoy behavior

1. Ask for location only after the member chooses **Share my location**. Explain who can see it, the expiry time and how to stop. Provide pause, resume and stop. Start a fresh publishing session on resume. On pause, stop or removal, clear the marker and current fix rather than leaving an old location visible. Enforce expiry on the server even when the phone closes.
2. Use a sample shaped like `{ sessionId, vehicleId, seq, capturedAt, lat, lng, accuracyM, speedMps, headingDeg }`. Reject out-of-range coordinates, negative accuracy, old sessions and implausible timestamps. Store a server receipt time. Ignore out-of-order and duplicate samples.
3. Display `Math.round(speedMps * 3.6)` only for a finite, nonnegative speed from a fresh fix. Zero means stopped. A missing speed displays an em dash. A value of 80 km/h is an example, never a default. Use device heading when reliable and avoid spinning a stationary marker.
4. Start with a target publish interval of 5 seconds while moving and 15 seconds while stationary. Treat fixes older than 30 seconds as stale and show age instead of speed. At 120 seconds hide the marker and show Offline in the list. Use the older of capture and receipt for freshness after timestamp validation. Never replay a backlog of old coordinates as current.
5. Calculate ahead and behind from signed progress along the same active route revision. If map matching is uncertain, display a neutral separation or unknown. Never infer direction from a straight-line distance. Label ETA unavailable when routing fails.
6. Offer a configurable gap alert. Suggested default is a 2 km trailing gap sustained for 30 seconds with fresh samples. Clear below 1.5 km and wait at least two minutes before repeating. Expire the timer when either car goes stale. Use a clock-controlled test for all boundaries.
7. End sharing on trip completion, expiry, sign-out or membership removal. Purge current fixes on termination, minimize retained data and exclude coordinates from routine logs. Keep the recap to aggregate distance and explicitly selected stops by default.

## 8. Product rules that must survive implementation

**Alerts and safety.** Support Fuel stop, Restroom, Food, Slow down, Breakdown, Ready and Emergency stop. Separate urgent stop requests from SOS. Confirm SOS, name the recipients, show the location age and disclose that it is a group alert. Never imply emergency services were contacted. If offline, show failure immediately and offer retry. Never auto-send an old SOS after reconnection. Offer device calling only through a visible user action. Keep planning and typing available to passengers and favor glanceable controls for drivers.

**Planning and offline use.** Cache the app shell and a user-selected itinerary with its last update time. Scope cached data to the signed-in member and clear it on sign-out or loss of access. Queue only safe, replayable edits, such as packing changes. Show conflicts instead of overwriting newer records. Distinguish an exported itinerary from full offline navigation. Confirm place suggestions before adding them.

**Wallet.** Store integer centavos. Split among selected people at the time of purchase. Allocate the remainder one centavo at a time in a stable participant order. Example — ₱100.00 split three ways gives ₱33.34, ₱33.33 and ₱33.33. Require nonnegative custom shares summing exactly to the bill. Keep historical shares when someone leaves. Member balance equals paid minus allocated plus confirmed transfers sent minus confirmed transfers received. Positive means the member gets money back. The group balance must always sum to zero. A QR display or scan never confirms payment. Begin with manual, mutually confirmed settlement. Use GCash or Maya payment integration only when actually configured and validated.

**Takumi and radio.** Answer totals, fuel, next stop and last vehicle from deterministic functions first. An optional model can explain those results through server-side, read-only tools scoped to the current trip. Keep precise location, contacts and payment details out of prompts unless required and explicitly allowed. Treat member-written content as untrusted data. Cite data age, admit missing information and never trigger an SOS, payment or trip change through chat. Request microphone access on demand. End transmission on release, cancel, loss of focus or disconnect. Do not retain recordings by default.

**Memories.** Let members add photos, choose location labels, remove their own uploads and preview a recap. Validate file type and size, strip embedded geolocation by default and keep originals private. Share only after recipient or destination confirmation. Show planned distance separately from measured travel. Do not fabricate a traveled distance.

## 9. Baguio test trip

The following numbers are illustrative. Interpret the example times as local times on the same demo day, with an injected clock set to 08:04. Demo positions and distances must never drive real navigation. They are sufficient to implement the demo even if you have only this Markdown file. With the kit, use `reference/baguio.json` and `reference/vehicles/`. The optional command `node reference/check-fixture.mjs` checks the sample itself. Write separate tests against the application.

**Baguio Road Trip** runs from Dagupan at 06:30 through Sison at 07:45 for coffee and Rosario at 08:15 for fuel, arriving in Baguio at 09:42. Mark the first two stops visited. The next stop is Rosario. Keep `TR8264` reserved for the demo.

| Driver | Vehicle and role | Speed at first frame | Position relative to you | Arrival |
| --- | --- | ---: | --- | --- |
| You | Black Xpander, member | 78 km/h | Reference | 09:42 |
| Mika | White Montero Sport, leader | 82 km/h | 0.8 km ahead | 09:40 |
| Carlo | Green Kona Hybrid, sweeper | 74 km/h | 1.2 km behind | 09:45 |

- Show 3 of 5 packed initially. Checking Carlo's first aid kit changes progress to 4 of 5. Give Mika and Carlo an initial vote for the picnic. Your vote brings it to three. Moving your vote to the café leaves the result at two to one.
- A 76 km trip at 12 km/L and ₱62/L with zero tolls uses 6.3 L on display and costs ₱392.67. Calculate with unrounded liters. Reject zero efficiency.
- You paid ₱1,800 for fuel, Mika paid ₱720 for breakfast and Carlo paid ₱90 for parking. Split all equally. Total ₱2,610, share ₱870 each. You receive ₱930, Mika owes ₱150 and Carlo owes ₱780. After Mika's confirmed ₱150 transfer to you, her balance is zero and you are still owed ₱780.
- Send “I need to refuel” once, retry the same request and expect one chat item. A second member acknowledges it. The sender sees the acknowledgement. An outsider sees neither the trip nor the alert.

## 10. Verification and handoff

Use the repository's actual scripts. For a new build, provide equivalent scripts for the targets below and document them in the README. These commands are planned targets until the app is scaffolded.

```sh
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

- **Unit tests** cover missing, zero and independent speeds, stale thresholds, signed gaps, vote changes, countdown across midnight, fuel rounding, uneven splits and zero-sum balances.
- **Integration tests** use two members and one outsider. Exercise role changes, expired invitations, duplicate writes, unauthorized subscriptions, storage access, revocation while connected and expired tracking sessions.
- **Browser tests** cover create, join, location consent or denial, simulated motion, stop request, acknowledgement, offline itinerary, reconnect, expense edits, recap and end trip. Use independent browser contexts for shared-mode tests.
- **Device checks** cover Android Chrome and iOS Safari, foreground versus locked screen, slow network, recovery, battery use, permission changes and large text. Record real device checks separately from emulation.
- **Release checks** require a production build, applied migrations tested against a disposable database, non-demo configuration, restricted tokens, monitoring without private payloads and a recovery plan. A successful local demo alone does not establish readiness for real trips.

After each milestone, update `docs/PROGRESS.md` using this structure. Identify unrun tests and exact blockers. Keep the next action small enough for a different coding agent to pick up.

```md
## YYYY-MM-DD · Milestone ID · Branch or commit

- Completed behavior and files changed
- Tests run, commands, results and screenshots
- Remaining mock behavior and unverified integrations
- Schema changes, configuration names and rollback notes
- Known issues and decisions
- Next task and its acceptance check
```

### Implementation references

[Codex project instructions](https://developers.openai.com/codex/guides/agents-md/) · [Claude Code project memory](https://code.claude.com/docs/en/memory) · [Browser speed readings](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/speed) · [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)
