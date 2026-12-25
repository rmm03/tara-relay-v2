# TaraRelay · Codex

Read [TaraRelay.md](./TaraRelay.md) in full before implementing any TaraRelay work. It is the shared product specification and acceptance checklist for Codex and Claude Code. Follow existing repository conventions. Look for nested instructions in the paths you edit.

If the user asks to start or continue development, inspect the current implementation and any docs/PROGRESS.md first. Pick the first unfinished milestone with satisfied dependencies unless the user specifies another scope. Implement it, run the relevant checks and record evidence and the next step in docs/PROGRESS.md. Keep simulated data separate from live trip data. Never report a simulated integration as working in production.

## Source included

Read README.md and docs/PROGRESS.md before scaffolding. The editable demo lives in `dist/`. Do not delete it as build output. Run `npm test` for the baseline and `npm run dev` for local testing. The planned framework and backend in the guide are future work.
