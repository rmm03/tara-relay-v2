# TaraRelay · Claude Code

@TaraRelay.md

Use the imported specification as the shared plan with Codex. If imports are unavailable, open TaraRelay.md directly. Follow existing repository conventions and any instructions local to the code you change.

When asked to start or continue development, inspect the implementation and any docs/PROGRESS.md. Take the first unfinished milestone with satisfied dependencies unless the user specifies another scope. Implement, test and record the evidence and next step there. Keep simulated data separate from live trip data. Never report a simulated integration as working in production.

## Source included

Read README.md and docs/PROGRESS.md before scaffolding. The editable demo lives in `dist/`. Do not delete it as build output. Run `npm test` for its baseline.

The production app is in `web/`. Shared engineering rules, layers and test commands are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Read them before changing `web/`, and [docs/DATABASE.md](docs/DATABASE.md) before changing a migration.
