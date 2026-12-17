# Host Desk

Jira and Confluence as the front desk for short-stay rentals.

Codegeist 2026 submission draft. Track: Apps for Specialized Industries (hospitality). Bonus claims: Atlassian MCP, Teamwork Graph, Rovo agents.

## What it does

Short-stay hosts and small property managers often run guest support, repairs and cleaning schedules out of chat groups and memory. Host Desk puts all three into Jira and Confluence:

- **Answers guest questions from house manuals.** Each property has a Confluence page labelled `house-manual`. When a host asks the Rovo agent about Wi-Fi, hot water, power cuts, AC or check-in, it searches the manuals and returns the matching steps and page link. If the manual does not cover a question, it says so rather than guessing.
- **Logs guest issues in Jira.** After the host confirms the unit, problem and urgency, the agent creates a Jira work item labelled with the unit, property and urgency, and assigns it round-robin to the next person on the repairs team.
- **Plans cleaning turnovers.** From check-outs on a chosen date (tomorrow by default), Host Desk creates one Jira cleaning task per departing unit, assigns them round-robin across the cleaning team, and flags same-day turnovers where a new guest arrives the same day.
- **Shows the day in one place.** A Today screen in Jira displays check-outs, check-ins, occupied units, cleaning tasks and open guest issues for today or tomorrow across all properties.
- **Exposes the same tools over MCP.** Any partner or ops person using an external MCP client (such as Claude, ChatGPT or Cursor) or a custom Rovo Studio agent can run the same four actions with their own Atlassian permissions.

The built-in sample portfolio models a four-property, 19-unit Tricity rental business (Mohali Homestay, Aerocity Studios, Sector 17 Suites and Pine Ridge Cottages) with fictional bookings and house manuals.

## How we built it

Host Desk is a single TypeScript Forge app (`nodejs24.x` runtime) with zero external network calls and zero Forge LLM cost. Rovo or the connected MCP client handles the language layer, while all business logic lives once in shared `*Core` functions called by the Rovo agent, the MCP server and the UI resolver.

### Rovo agent and actions (`rovo:agent`, `action`)

- `rovo:agent` (`host-desk-agent`): Uses a prompt stored as a resource (`resource/agent/prompt.txt`) that tells the agent to answer only from manual passages, never share lockbox or door codes, and ask for confirmation before creating work items.
- Four `action` modules:
  - `find-answer` (`GET`): Searches Confluence house manuals using CQL, falls back to KVS copies if needed, and ranks sections by keyword and synonym matching (such as geyser and hot water).
  - `log-guest-issue` (`CREATE`): Creates a Jira work item, attaches `host-desk` and `guest-issue` labels, sets a due date for urgent items, and assigns the next repairs person.
  - `plan-turnovers` (`CREATE`): Reads check-outs and same-day arrivals for the target date, creates one Jira task per unit (skipping units already planned for that date), and records the task key in KVS.
  - `today-summary` (`GET`): Summarises check-outs, check-ins, same-day turnovers, cleaning tasks and open guest issues for today or tomorrow.

### Rovo MCP (`rovo:mcp`)

- Declares one `rovo:mcp` module (`host-desk-mcp`) exposing `find-answer`, `log-guest-issue`, `plan-turnovers` and `today-summary`, along with `app.rovo` discovery metadata (`tag`, `description`, `keywords`) in `manifest.yml`.
- Works in Rovo Studio agents and, once enabled by a site admin in Atlassian Administration, from external MCP clients at `https://mcp.atlassian.com/forge/<appId>`.

### Confluence

- Uses the Confluence REST API v2 (`/wiki/api/v2/spaces`, `/wiki/api/v2/pages`) to list spaces and create or read house manual pages, and v1 (`/wiki/rest/api/content/{id}/label`, `/wiki/rest/api/search`) to add labels (`house-manual`, `hd-<propertyId>`) and run CQL searches.
- All calls run as the current user (`api.asUser().requestConfluence`), with plain-text copies stored in KVS as a fallback so `find-answer` still works if Confluence is unavailable.

### Jira (`jira:globalPage`, UI Kit, REST v3)

- `jira:globalPage` (`host-desk-today`) renders a native `@forge/react` UI Kit screen with two tabs: **Today** (day switcher for Today/Tomorrow, summary counts, check-outs with a same-day turn lozenge, check-ins, cleaning tasks and open guest issues) and **Setup** (Jira project, Confluence space, team links or fallback user pickers, **Check connections**, **Save settings**, **Load sample rentals** and **Clear sample data**).
- Uses Jira REST v3 (`/rest/api/3/project/search`, `/rest/api/3/issue/createmeta/{project}/issuetypes`, `/rest/api/3/issue`, `/rest/api/3/issue/{key}/assignee`, `/rest/api/3/search/jql`, `/rest/api/3/serverInfo`, `/rest/api/3/user`) as the current user (`api.asUser().requestJira`).

### Teamwork Graph

- `src/lib/teams.ts` queries the Teamwork Graph API (`api.asUser().requestTeamworkGraph`) using the curated `atlassianTeamMembers` query (`read:graph:team:atlassian` and `read:graph:user:atlassian` scopes) to resolve members of the cleaning and repairs teams.
- If a team link is not configured or returns empty, Host Desk falls back to the people selected in Setup so assignments still work.

### Forge KVS (`storage:app`)

- Stores app settings (`settings`), property and unit definitions (`property:<propertyId>`), bookings keyed by check-out date (`bk:<checkOut>:<bookingId>`) for prefix queries, turnover records (`to:<date>:<unitId>`) for idempotent cleaning plans, fallback manual text (`manual:<propertyId>`), and round-robin counters (`rr:cleaning`, `rr:repairs`).

## What's next

- Import live bookings from Airbnb and Booking.com iCal calendar feeds.
- Add a Jira Service Management portal so guests can submit issue reports directly into the same triage flow.
- Track room linen and consumable stock with low-stock replenishment tasks in Jira.
- Add multi-site settings and publish to the Atlassian Marketplace for small hospitality teams.
