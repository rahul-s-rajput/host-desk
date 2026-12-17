# Testing Host Desk (Judges Guide)

Thank you for trying Host Desk. All AI reasoning runs through Atlassian Rovo at zero extra LLM cost, and all property, booking, issue, and house manual data stays inside your Atlassian site.

**Install link:** `<INSTALL_LINK_HERE>`

## Before you start

- You need to be a site admin on a Jira + Confluence site.
- **The Rovo parts need a site with Rovo**, such as a Forge or One Atlassian demo site. You can tell by the **Ask Rovo** button in the Jira top bar. The Rovo parts are the Host Desk agent in Rovo Chat (thing to try 1), manual gaps on the Manual tab (they come from questions asked in chat, thing to try 4) and the optional MCP connection.
- **Everything else works on a free Atlassian developer site without Rovo**: Quick start, the Today screen and unit board, rescue moves, auto-triage of Jira work items, closing cleanings, the morning routine and daily brief, the issue panel, the dashboard gadget, the Confluence unit status macro and urgent escalation.
- The demo video shows the Rovo parts working end to end, in case your site does not have Rovo.
- On a brand new Jira site, Jira may first show **Select a template for your first space**. You can skip it: Quick start creates the Host Desk project for you.

## Setup (5 steps, about 3 minutes)

1. Open the install link above and install Host Desk in **Jira** on your demo site. (About 1 minute.)
2. Also install it on **Confluence** on the same site when the install screen offers it. House manuals, the daily brief and the live unit status macro live in Confluence.
3. In Jira, open **Apps** in the left sidebar, then **Host Desk**, then the **Setup** tab.
4. Press **Quick start** and wait about 40 seconds until all 5 steps show **OK**. Host Desk creates a Jira project (`HD`, or `HD2` if that key is taken), creates a Confluence space (`HOSTDESK`), connects your Cleaning and Repairs teams (Teamwork Graph teams if you have them, otherwise your own account as the fallback, which is expected on a new site), loads 4 fictional properties (19 units) and 2.5 weeks of bookings around today, and checks every connection.
   - If a step shows **Failed**, read its message, fix what it says (for example pick an existing Jira project in section 1 of Setup), then press **Quick start** again. It is safe to press twice.
5. Open Rovo Chat: press **Ask Host Desk** on the Today tab, or **Ask Rovo** in the top bar and pick **Host Desk** from the agent selector (**Browse agents** if it is not listed yet).

## 9 things to try

1. **Try the conversation starters in Rovo Chat:**
   - *"What needs attention before today's check-ins?"* (shows high/medium at-risk arrivals sorted by check-in time)
   - *"Guest in Room 2 says the geyser isn't heating"* (answers from the Mohali Homestay Confluence house manual; can offer to log an urgent issue if the steps fail)
   - *"Plan tomorrow's cleanings"* (proposes tomorrow's check-outs, waits for your yes, then creates Jira cleaning tasks across the Cleaning team)
   - *"Is there a hairdryer in Deodar?"* (finds no answer in the manual, records a manual gap, and offers to add your answer or ask the owner)
   - You can also try a Hindi, Punjabi, or Hinglish guest message to see the English host answer plus a `Message for the guest:` block.
2. **Type a work item directly in Jira mentioning a unit (e.g. `Room 3`):**
   - Create a Jira work item in the Host Desk project with summary `"Room 3 geyser not heating"` or `"Studio A5 AC cooling weak"`.
   - Host Desk auto-triages it (`host-desk`, `guest-issue`, `unit-*`, urgency priority), assigns it to Repairs, posts the matching house manual passage as a comment, detects duplicates (commenting `"Looks like a duplicate of ..."` and linking it as `duplicates`), and flags 2nd+ faults of the same category in 30 days.
3. **Close a cleaning task:**
   - Open a `turnover` cleaning task created on **Today > Cleaning board** and transition it to **Done**.
   - Return to **Host Desk > Today** and **Activity**: the unit now shows **Ready**, arrival risk updates, and the Activity feed logs the completion.
4. **Check the Manual tab:**
   - Open **Host Desk > Manual** to see unanswered guest questions recorded by `find-answer` (such as *"Is there a hairdryer in Deodar?"*).
   - Try **Ask page owner** (creates a Jira item linking the Confluence page and marks the gap `asked owner` with the Jira key link) or enter an answer and press **Add to manual** (appends to the Confluence page and resolves the gap).
5. **Press "Run morning routine now" (Today or Setup tab):**
   - Plans today's cleanings if needed, comments on any open guest issues blocking high-risk check-ins today, and creates/updates the **Daily brief** Confluence page under **Daily briefs**.
   - Follow the **Daily brief** link on Today (also available via Rovo's `today-summary`).
6. **Open the Host Desk panel on any tagged Jira work item:**
   - Open any guest issue or cleaning task in the Host Desk project. Next to the work item title, click the small apps icon, then **Host Desk**. The panel opens under the description.
   - View current stay status, next arrival & risk, the matching house manual troubleshooting snippet, recent faults in that unit, or mark a cleaning task ready in one click.

7. **Click a tile on the Unit board (Today):**
   - Every unit is a coloured tile: green Ready, yellow Cleaning, red Issue, blue Occupied, grey Vacant.
   - Click one to see who is staying, who arrives, the cleaning task, open issues and the house manual, or press **Ask Host Desk** about that unit.
8. **Add the "Host Desk today" gadget to a Jira dashboard:**
   - **Dashboards > Create dashboard > Add gadget**, search **Host Desk today**, add it.
   - It shows check-outs, check-ins, occupancy, open and urgent issues, escalated issues, at-risk arrivals and unit states, with an **Open Today** button.
9. **Open any house manual page in Confluence:**
   - Quick start puts the **Host Desk unit status** macro under the first paragraph, so each manual shows that property's live unit board. You can also insert it on a page by typing `/Host Desk unit status`.
   - Urgent escalation: an urgent guest issue still in To Do after 2 hours (change it in **Setup**) gets a comment, moves to Highest priority and shows as **Escalated** in red on Today, on the gadget and on the macro. **Setup > Check urgent issues now** runs the same check without waiting for the hourly trigger.

## Optional: Connect an external MCP client

Host Desk exposes all 9 actions through its Forge `rovo:mcp` server:

1. In **Atlassian Administration**, enable external Rovo MCP access for your organization/site.
2. Connect your MCP client (Claude Desktop, Claude Code, Cursor, etc.) to `https://mcp.atlassian.com/forge/<appId>` (using the `app.id` UUID from `manifest.yml`) and complete the Atlassian sign-in prompt.
3. Optionally load the skill file at [public-skill/host-desk/SKILL.md](../public-skill/host-desk/SKILL.md) (see [public-skill/README.md](../public-skill/README.md) for setup notes and example prompts).

## Resetting

**Setup > Remove all sample data** clears everything Host Desk created. In a new Jira business project even site admins often lack the **Delete issues** permission, so Host Desk then closes its sample work items and removes its labels instead of deleting them. Either way, pressing **Quick start** again rebuilds a clean demo.
