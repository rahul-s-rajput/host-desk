# Host Desk

**Jira and Confluence as the front desk for short-stay rentals.** Guest problems become Jira work items for the right person, cleanings are planned from check-outs, and a Rovo agent answers guests' questions from your own house manual. The same tools work from Claude, ChatGPT or Cursor through an MCP server.

Codegeist 2026 · Apps for Specialized Industries (hospitality) · Bonus claims: Atlassian MCP, Teamwork Graph, Rovo agents

> Draft for the Devpost page. Replace the bracketed parts before submitting.

## Inspiration

My mother runs a four-room homestay in Mohali with two partners. Guests message at 11 PM that the geyser isn't heating. Cleaners need to know which rooms turn over tomorrow. The three partners each see a different slice of it in WhatsApp, and the fix for the geyser is in someone's head, not written down.

Small hosts and property managers running 10 to 200 units have the same problem at a bigger scale: the knowledge is scattered, the work is shared, and nobody has one view of the day. Atlassian already runs facility teams on Jira Service Management. Host Desk brings that to hospitality.

## What it does

- **Answers guest questions from the house manual.** Each property has a Confluence page. Ask the Host Desk agent in Rovo Chat "Guest in Room 2 says the geyser isn't heating" and it quotes the reset steps from that property's manual, including room-specific notes, and links the page. If the manual doesn't cover it, it says so instead of guessing.
- **Logs guest issues for the right person.** With one confirmation, the agent creates a Jira work item labelled with the unit, property and urgency, and assigns the next person on the repairs team.
- **Plans cleanings from check-outs.** "Plan tomorrow's cleanings" creates one cleaning task per check-out, spread across the housekeeping team, and flags same-day turnovers that must be ready by check-in time.
- **One screen for the day.** The Host Desk page in Jira shows today's or tomorrow's check-outs, check-ins, occupancy, cleaning tasks and open guest issues across every property.
- **Works from any AI client.** A partner who never opens Jira can ask Claude "What's happening at the properties tomorrow?" through the Host Desk MCP server and get the same answer from the same data.

The sample portfolio is a small Tricity property manager: 4 properties, 19 units in Mohali, Chandigarh and Kasauli, two and a half weeks of bookings and a house manual per property. All of it is fictional.

## How we built it

One Forge app in TypeScript with UI Kit:

| Part | Forge module or API |
| --- | --- |
| Host Desk agent | `rovo:agent` with a prompt tuned for hosts |
| find-answer, log-guest-issue, plan-turnovers, today-summary | `action` (four Forge functions) |
| MCP server for external AI clients | `rovo:mcp`, exposing the same four actions |
| Today screen with Setup | `jira:globalPage`, UI Kit |
| Who's on housekeeping and maintenance | Teamwork Graph API, curated `atlassianTeamMembers` query, with people picked in Setup as a fallback |
| Properties, units, bookings, settings | Forge KVS storage |
| House manuals | Confluence pages labelled `house-manual`, searched with CQL |
| Guest issues and cleanings | Jira work items with Host Desk labels |

The agent, the MCP server and the screen all call the same four functions, so the logic exists once. The app makes no external calls and uses no Forge LLMs: Rovo does the language part, and everything stays inside Atlassian.

## Challenges

[Fill in from the build: for example Confluence access from a Jira app, the Teamwork Graph Preview query shape, getting the agent to confirm before creating.]

## Accomplishments

[Fill in.]

## What we learned

[Fill in.]

## What's next

- Import real bookings from Airbnb and Booking.com calendar exports (iCal).
- A Jira Service Management portal so guests can report issues themselves.
- Inventory for linen and supplies, with low-stock tasks.
- Marketplace listing for small hosts and property managers.

## Built with

Atlassian Forge, Rovo agents, Rovo MCP, Teamwork Graph, Jira, Confluence, Forge UI Kit, Forge KVS, TypeScript.

## Setup for judges (about 3 minutes)

1. Install Host Desk with this link: [distribution link]. Install it in **Jira** and then in **Confluence** on the same site.
2. In Jira, open **Apps**, then **Host Desk**, then the **Setup** tab.
3. Pick a Jira project (any existing one) and a Confluence space. Pick yourself under Cleaners and Repairs people (or paste a team link). Press **Save settings**.
4. Press **Load sample rentals**. This adds 4 fictional properties, 19 units, bookings around today, 4 house manual pages and 2 sample guest issues.
5. Open the **Today** tab and switch between Today and Tomorrow.
6. Open **Rovo Chat**, pick the **Host Desk** agent and try:
   - "Guest in Room 2 says the geyser isn't heating" (then say yes to log it)
   - "Plan tomorrow's cleanings" (then say yes)
   - "What's happening at the properties tomorrow?"
7. Optional, MCP from an external client: a site admin turns on Host Desk's tools in Atlassian Administration (Apps, Sites, your site, Connected apps, Host Desk, Tools). Then add `https://mcp.atlassian.com/forge/[appId]` as a remote MCP server in Claude, Cursor or another client and sign in. The tools also show in Rovo Studio without this step.

**Clean up:** Setup, **Clear sample data** removes Host Desk's stored data. The Jira work items and Confluence pages it made are labelled `host-desk` and can be deleted from there.

## How it meets the technical rules

A Forge app on Jira and Confluence using `rovo:agent`, `action`, `rovo:mcp`, `jira:globalPage` (UI Kit), Forge KVS, the Jira and Confluence REST APIs and the Teamwork Graph API. Built after 27 Oct 2026.

## Video

[YouTube link, public, under 5 minutes]
