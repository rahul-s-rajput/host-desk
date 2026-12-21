# Host Desk Skill for MCP Clients

Open skill package for connecting Claude Code, Claude Desktop, Cursor, and other MCP-compatible clients to Host Desk in Atlassian Jira and Confluence.

This folder (`public-skill/`) is MIT licensed. See [LICENSE](LICENSE). The rest of the repository is not covered by this license.

## Setup

1. Replace `<appId>` with your Host Desk Forge app UUID (`app.id` in `manifest.yml`, without the `ari:cloud:ecosystem::app/` prefix if using the direct endpoint format, or use your site's Forge MCP URL):
   - Forge MCP server URL: `https://mcp.atlassian.com/forge/<appId>`
2. An Atlassian org or site admin must turn on external Rovo MCP access in **Atlassian Administration** before third-party clients can connect and consent to tools.
3. Add the MCP server to your client (Claude Code, Claude Desktop, or Cursor) and sign in with your Atlassian account when prompted.
4. Copy the `host-desk/` folder (`public-skill/host-desk/SKILL.md`) into your client's skills directory (for example `.claude/skills/host-desk/SKILL.md` in Claude Code or upload `SKILL.md` to Claude Desktop Skills).

## Available Tools

### Read tools (safe to run automatically)
- **`find-answer`** — Searches Confluence house manual pages (Wi-Fi, geyser/hot water, AC, power, check-in, parking, rules) and records unanswered questions as gaps.
- **`today-summary`** — Summarises check-ins, check-outs, same-day turnovers, cleaning tasks, at-risk arrivals, and open guest issues for a date (defaults to today).
- **`find-free-units`** — Finds open units for a stay window and guest count (excluding units with open urgent faults), ranked nearest to a unit.
- **`manual-gaps`** — Lists unanswered guest questions sorted by how often they were asked.

### Write tools (confirm with the host first)
All write tools modify Jira or Confluence. Always state the details and ask the user for a clear yes before invoking:
- **`log-guest-issue`** — Creates a Jira repair task for a unit and assigns it to the repairs team.
- **`plan-turnovers`** — Creates one Jira cleaning task per check-out on a date across the cleaning team (defaults to tomorrow; skips already-planned units).
- **`move-guest`** — Moves an arriving guest booking to a free unit, creates a cleaning prep task, and comments on open issues.
- **`add-to-manual`** — Appends a confirmed Q&A section to a Confluence house manual page and marks the gap answered.
- **`request-manual-answer`** — Creates a Jira work item assigned to the house manual page owner to answer an open gap.

## Example Requests

1. *"What needs attention before today's check-ins?"*
2. *"Guest in Room 2 says the geyser isn't heating."*
3. *"Find an alternative unit for today's arrival in Studio A5 for 2 nights."*
4. *"Plan tomorrow's cleanings for all properties."*
5. *"What questions are missing from our house manuals?"*
