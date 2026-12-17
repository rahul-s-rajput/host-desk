# Host Desk: rules for the coding agent

Antigravity loads this file on every turn. Keep it short. Detail lives in the files it points to.

## What this project is

Host Desk is an Atlassian Forge app for Codegeist 2026 (Specialized Industries track, hospitality). It runs the day-to-day of short-stay rentals inside Jira and Confluence:

- a Rovo agent (`rovo:agent`) that answers guest questions from house manual pages, logs guest issues and plans cleanings,
- four Forge actions (`action`): `find-answer`, `log-guest-issue`, `plan-turnovers`, `today-summary`,
- an MCP server (`rovo:mcp`) that exposes the same four actions to Claude, ChatGPT, Cursor and other clients,
- a Today screen (`jira:globalPage`, UI Kit) with a Setup tab and a "Load sample rentals" button,
- Teamwork Graph for who is on the cleaning and repairs teams, with people picked in Setup as a fallback,
- Forge KVS storage for properties, units, bookings and settings.

Deadline: submit by Tue 22 Dec 2026, 8 PM IST. Devpost closes Wed 23 Dec 1:30 AM IST.

## Where things are

- `manifest.yml`: every module, function, resource and scope.
- `src/index.ts`: exports the five handlers named in the manifest.
- `src/actions/`: one file per action. Each exports `<name>Core(input)` (pure logic) and `<name>(payload)` (Forge handler with try/catch).
- `src/lib/`: `store.ts` (KVS), `jira.ts`, `confluence.ts`, `teams.ts` (Teamwork Graph), `day.ts` (day view), `text.ts` (manual search), `dates.ts`, `types.ts`.
- `src/resolvers/ui.ts`: resolver for the Today screen, including the "Check connections" diagnostic.
- `src/frontend/index.tsx`: UI Kit screen.
- `src/sample/`: fictional properties, bookings generator, house manual content, loader.
- `resource/agent/prompt.txt`: the Rovo agent prompt.
- `BUILD_ORDER.md`: day-by-day plan and the Thursday kill switch. Read it before starting a session.
- `NOTES.md`: doc sources, what is unconfirmed, known risks.

## Hard rules

1. Cost must stay ₹0. Never add Forge LLM modules, `llm` permissions, paid APIs or external `fetch` egress. Rovo does all the AI.
2. Never invent Forge APIs. Before using a module, manifest property, scope, UI Kit component or `@forge/*` function you haven't seen in this repo, look it up with the `forge` MCP docs server (see `.agents/mcp_config.json`) or ask me to check the docs. If you can't confirm it, say so in a code comment marked `UNCONFIRMED`.
3. UI Kit only (`@forge/react`, `render: native`). No Custom UI, no HTML, no CSS files, no browser `fetch`.
4. All Jira and Confluence calls go through `src/lib/jira.ts` and `src/lib/confluence.ts`, using `route` template literals. Use `asUser()` unless a note says otherwise.
5. All storage goes through `src/lib/store.ts`. Keep the key layout documented at the top of that file up to date.
6. One source of logic: the agent, the MCP server and the Today screen all call the same `*Core` functions. Don't copy logic into the resolver or the frontend.
7. Actions return `{ ok: boolean, message: string, ...data }`. `message` is plain English the agent can read out. Never throw out of a handler.
8. Dates are `YYYY-MM-DD` strings in the host's time zone (`settings.timezone`, default `Asia/Kolkata`). Use `src/lib/dates.ts`, never `new Date().toISOString()` for "today".
9. Sample data is fictional. Never add real names, phone numbers, addresses, Wi-Fi passwords or door codes.
10. Scope changes need `forge deploy` and then `forge install --upgrade`. Tell me when a change adds a scope.
11. Don't run `forge deploy -e production`, `forge install` on a new site, or anything that changes the Devpost entry without asking me first.

## How to check your work

Run these in order after every change, and fix what they report before moving on:

1. `npm run typecheck`
2. `forge lint` (catches missing scopes and manifest errors)
3. `forge deploy` (development environment)
4. Test on the demo site, then read `forge logs`

When a step fails, show me the exact error text before changing code.

## Style

- TypeScript, strict mode, small functions, early returns.
- Comments explain why, not what. Keep the doc links at the top of each lib file.
- User-facing text: short plain sentences, no jargon, no exclamation marks.
- Keep edits small and per file, and say which files you changed.
