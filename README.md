# Host Desk

**The front desk for short-stay rentals, in Jira and Confluence.** Urgent guest issues, at-risk arrivals, cleanings and a house manual that learns, all in one place. Built on Forge with a Rovo agent, an MCP server and Teamwork Graph.

Codegeist 2026 · Apps for Specialized Industries (hospitality) · Bonus claims: Atlassian MCP, Teamwork Graph, Rovo agents

- **Demo video (3:55):** https://youtu.be/ubyL4ZCkhdE
- **Try it:** the install link and a 3-minute setup are in [docs/JUDGES.md](docs/JUDGES.md)

## Why

Meera, a fictional host, runs 19 short-stay units across four properties near Chandigarh with a small team for cleaning and repairs. At 11 at night a guest says the geyser in Room 2 isn't heating, tomorrow's arrival has a broken AC, and the cleaners still don't know which rooms to clean. The fix for the geyser is in someone's head, not written down. Host Desk puts all of it in tools the team already uses.

## What it does

- **Today screen in Jira.** Urgent issues nobody has touched, arrivals at risk (with the reason and a suggested fix), the day's counts, a colour-coded unit board, the week ahead and a cleaning board, plus Activity, Manual and Setup tabs.
- **One-click rescue moves.** **Move guest** shows exactly what will happen, then moves the booking to a free unit, creates a prep task in Jira and comments on the open issues.
- **Triage for every new guest issue.** Unit and urgency labels, a priority, the next person on the repairs team, the fix from the house manual as a comment, and a link to an open issue for the same fault.
- **Escalation.** An urgent issue with no progress for 2 hours gets a comment, Highest priority and an `escalated` label, and goes to the top of the Today screen.
- **The issue panel.** The current stay, the next arrival, the manual passage and the unit's recent history, right inside the issue.
- **A Rovo agent.** Answers from the property's house manual, writes a reply for guests who write in Hindi, Punjabi or Hinglish, and opens with today's question from the **Ask Host Desk** button.
- **A manual that learns.** When the manual has no answer, Host Desk says so and logs the question. The host answers once on the Manual tab, and the answer goes into the Confluence page.
- **A morning routine.** Plans the day's cleanings from check-outs across the cleaning team, comments on any open issue that puts a high-risk arrival at risk, and writes a daily brief page in Confluence.
- **Outside Jira too.** A Jira dashboard gadget, a Confluence macro with the live unit board, and an MCP server for Claude or any MCP client.

The sample portfolio (4 properties, 19 units in Mohali, Chandigarh and Kasauli, bookings around today and a house manual per property) is fictional. **Quick start** in Setup loads it in about a minute.

## How it is built

One Forge app in TypeScript with UI Kit. It has no servers of its own, makes no external calls and uses no Forge LLMs: Rovo or the connected MCP client does the language work. Data lives in Jira, Confluence and Forge storage.

| Part | Forge module or API |
| --- | --- |
| Host Desk agent and 3 skills | `rovo:agent`, `rovo:skill` |
| 9 actions: find-answer, log-guest-issue, plan-turnovers, today-summary, find-free-units, move-guest, add-to-manual, request-manual-answer, manual-gaps | `action` |
| MCP server for external AI clients | `rovo:mcp`, exposing the same 9 actions as tools |
| Today screen (Today, Activity, Manual, Setup) | `jira:globalPage`, UI Kit |
| Issue panel | `jira:issuePanel` |
| Dashboard gadget | `jira:dashboardGadget` |
| Live unit board on house manual pages | Confluence `macro` |
| Triage on create, ready-on-done | `trigger` on issue created and updated |
| Morning routine and escalation | hourly `scheduledTrigger` |
| Cleaning and repairs teams | Teamwork Graph API, with people picked in Setup as a fallback |
| House manuals and the daily brief | Confluence pages, searched with CQL |
| Properties, units, bookings, settings, manual gaps | Forge storage (`storage:app`) |

The agent, the MCP server, the triggers and every screen call the same core functions, so the logic exists once.

## What's next

- Import real bookings from Airbnb and Booking.com calendar feeds (iCal).
- A Jira Service Management portal so guests can report issues themselves.
- Inventory for linen and supplies, with low-stock tasks.
- A Marketplace listing for small hosts and property managers.

## More

- [docs/JUDGES.md](docs/JUDGES.md): install link, setup and 9 things to try
- [public-skill/](public-skill/): an open skill for MCP clients
- [docs/PRIVACY.md](docs/PRIVACY.md): privacy policy
