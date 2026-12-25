# TaraRelay

**Travel together. Stay connected.** This project contains the complete editable web prototype, the mobile screen gallery and a development guide shared by Claude Code and Codex.

## Production app

The new app is in [web/](web/). It needs Node.js 22.22 or newer (24 recommended) and pnpm 11.

```sh
cd web
pnpm install
pnpm dev
```

Open [localhost:3000](http://localhost:3000). It starts in demo mode with no keys or account.

For real accounts and shared trips on your own computer, start Docker, then:

1. Run `pnpm db:start`. It prints an API URL and a publishable key.
2. Copy `.env.example` to `.env.local`, set `NEXT_PUBLIC_APP_MODE=live`, and fill in those two values.
3. Run `pnpm dev`. Sign-in codes arrive at [localhost:54324](http://localhost:54324), not in a real inbox.

A Mapbox public token is optional. Without it the convoy list works, but not the live map, routes or nearby places.

See [architecture and test commands](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [API](docs/API.md), [decisions](docs/DECISIONS.md), [operations](docs/OPERATIONS.md) and [current progress](docs/PROGRESS.md). The rest of this file describes the original prototype.

## Run the prototype

1. Extract the entire ZIP into an empty folder and open that folder in your editor or terminal. The project root contains this README and package.json.
2. Use Node.js 20 or newer with npm. No package installation, account, API key or build is required for the prototype.
3. Run the following command.

```sh
npm run dev
```

Open [the app](http://127.0.0.1:4173/) or [the mobile gallery](http://127.0.0.1:4173/screens.html). The server listens on this computer only. Save changes and refresh the page. Press Ctrl+C to stop. If port 4173 is occupied, use `npm run dev -- 5173` and open the printed URL.

Without npm, run `node tools/serve.mjs`. With Python 3 instead of Node, use `python -m http.server 4173 --bind 127.0.0.1 --directory dist`. Use an HTTP server so that the gallery, assets and storage work on the same origin.

## What is included

The app in `dist/` is the original HTML, CSS and JavaScript source from prototype revision `0b50326`. Edit these files directly. There is no separate unbundled framework tree or compilation step. Keep this directory in source control. Git history, credentials and account-specific hosting configuration are excluded. The prototype is self-contained.

| File | Where to make a change |
| --- | --- |
| [dist/index.html](dist/index.html) | Page shell, CSS and script loading order |
| [dist/app.css](dist/app.css) | Colors, typography, tabs, sheets, breakpoints and safe areas |
| [dist/app.js](dist/app.js) | Sample data, local storage, view templates, dialogs, buttons and simulated updates |
| [dist/map.js](dist/map.js) | Illustrated route, local geography and labels |
| [dist/screens.html](dist/screens.html) | Interactive mobile gallery and view links |
| [dist/icons.js](dist/icons.js) and [dist/logo.svg](dist/logo.svg) | Bundled line icons and brand artwork |
| `dist/0.png`, `1.png`, `2.png` | Xpander, white Montero and green Kona, indexed by demo vehicle ID |
| `dist/join.svg`, `gcash.svg`, `maya.svg` | Sample QR images with demo text only |
| `dist/Inter.woff2`, `dist/*-license.txt` | Bundled font and attribution files. Keep notices with the assets. |
| [reference/baguio.json](reference/baguio.json) and [reference/vehicles](reference/vehicles/) | Expected sample values for tests and six named vehicle icons |
| [TaraRelay.md](TaraRelay.md) | Target architecture, backlog, roadmap and release checks |
| [docs/PROGRESS.md](docs/PROGRESS.md) | Current scope, test evidence and next task |

### Where to start in app.js

- Follow `render()` to `home()`, `mapView()`, `trip()`, `wallet()` and `connect()`. Buttons use `data-do` and the `act()` dispatcher.
- Look for `base`, `people`, `cars`, `save()` and `switchTrip()` for demo state. The app currently initializes its own data. The reference JSON is an independent test fixture.
- Look for `arrange()`, `bindMap()`, `speed()` and the 3-second interval for map behavior. The car positions are sample coordinates on an SVG illustration.
- Look for `bill()`, `balance()` and `estimate()` for cost calculations. The demo stores pesos. The planned shared ledger uses integer centavos.
- Inspect `signal()`, `ask()`, `beginTalk()` and `endTalk()` before integrating chat, Takumi or voice.

## Continue with Claude Code or Codex

Open the project root, including [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md). Both tools share [TaraRelay.md](TaraRelay.md). Start with this prompt.

> Read README.md, TaraRelay.md and docs/PROGRESS.md. Run npm test. Preserve the runnable prototype in dist/. Finish M0 by isolating demo state and the sample clock, then add browser tests for the mobile flow. Update docs/PROGRESS.md with results and the next unblocked milestone. Do not deploy or use production secrets.

## Verify changes

Run `npm test` from the project root. This checks the fixture, serves the actual packaged files on a temporary loopback port and executes the app scripts with a small in-memory DOM substitute. For layout and touch behavior also run the browser checklist below.

1. Open the gallery. Check Home, Map, Trip, Wallet, Connect, Packing, Vote and Memories.
2. At 360 × 720, tap the vehicle count and then a car. Check its role, speed, arrival and gap.
3. Check the first aid kit, vote for the picnic and post a fuel alert. Refresh and open Connect to find the message.
4. Check the wallet total of ₱2,610 with ₱870 per person. Open Settle up and confirm the demo warning.
5. Use a fresh browser profile to replay the initial state. The demo writes `tararelay-ui-v2` to local storage. Keep personal information out of trial entries.

## Optional asset regeneration

All runtime assets are included. Only when changing the Lucide selection or sample QR contents, edit [tools/create-assets.cjs](tools/create-assets.cjs). Run `npm install --prefix tools --ignore-scripts` with registry access and then `npm run generate:assets`. This overwrites the icon bundle and three sample QR graphics. Review the changes before committing.

## Scope

Local editing, trip switching, planning, voting, cost calculations, photo previews and chat history run in the browser. The simulated location controls, speed values, ETA, crew, alerts, radio and assistant illustrate the design. SOS only adds a local demo message. Payment QR codes cannot transfer funds. This code contains no production server, multi-device synchronization, emergency dispatch, live GPS tracking, audio transmission or model calls. See the development guide for the planned Next.js, Supabase and Mapbox integrations.
