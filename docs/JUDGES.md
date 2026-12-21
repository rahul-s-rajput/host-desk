# Testing Host Desk (Judges Guide)

Thank you for trying Host Desk. All AI reasoning runs through Atlassian Rovo at zero extra LLM cost, and all property, booking, issue, and house manual data stays inside your Atlassian site.

**Install link:** [Install Host Desk](https://developer.atlassian.com/console/install/3d8766ab-347c-4663-aa0a-51c1d2c91c30?signature=AYABeMVvVWQl1rLjK8%2Bib5zrUwEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBXvhySDfH8jC%2FpTF4tsVNMgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBqHadU20gFnUD4MuQIBEIA7teDBVLw6AeLERg5J8XQHp4iGvdqH5iBTCjB63zm%2BR2P%2B3jNWemDRk0VeP%2FxvyrP0ra2YVAck%2BS3dfu4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgG4PEm743FYT%2FvJb768n6UGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMxug%2B9lViOu%2Fiej%2F0AgEQgDv2%2Fj1K4A8Wr5SO0o7GVKsAdBB1gSYBNiDjvqgy7jw%2FqTEJUJSVMnpMUpmtbUva3onWt2FIwD6dIU7fMAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAfieI8Hji1ebWKJzIkWjUzkAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxl3CU76jh63NcVxHsCARCAO0HkJ3Bu0m1X2teBXVRn7n%2Fladu8UHOlkrBSlNgIYHy3tfjyJGsmilpu5Kc1KtBcQnAbDwOFIMyIMo3IAgAAAAAMAAAQAAAAAAAAAAAAAAAAANUJJ%2FoQWmMw1Y%2BjEcqBqpX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJcTdeX7LamEqnNKNC1cKDUPjHu4aTyMW3kqLCcHIPtSp1FPP%2BjRkje0mO1U0snyJXZS%2F8yrgpZ2%2F69Ses%2Bxbe1dFc%3D&product=jira&product=confluence) (installs the production version in Jira and Confluence; you need to be a site admin)

## Before you start

- You need to be a site admin on a Jira + Confluence site.
- **The Rovo parts need a site with Rovo**, such as a Forge or One Atlassian demo site. You can tell by the **Ask Rovo** button in the Jira top bar. The Rovo parts are the Host Desk agent in Rovo Chat (thing to try 1) and the optional MCP connection.
- **Everything else works on a free Atlassian developer site without Rovo**: Quick start, the Today screen and unit board, rescue moves, auto-triage of Jira work items, the Manual tab (gaps also come from new guest issues the manual only partly covers), closing cleanings, the morning routine and daily brief, the issue panel, the dashboard gadget, the Confluence unit status macro and urgent escalation.
- The demo video (https://youtu.be/ubyL4ZCkhdE, 3:55) shows the Rovo parts working end to end, in case your site does not have Rovo.
- On a brand new site, Jira may first show a setup screen such as **Select a template for your first space** or **Welcome to Service Collection, create your first space**. You don't need a space: Quick start creates the Host Desk project for you. If the screen has no Skip button, open `https://<your-site>.atlassian.net/jira/your-work` to get the normal Jira sidebar with **Apps**.

## Setup (5 steps, about 3 minutes)

1. Open the install link above and press **Get app**. Pick your site. (About 1 minute.)
2. In the same dialog, **tick Confluence** under "Select any additional Atlassian apps", then press **Install**. Forge lets an app have only one required product, so Confluence is unticked by default. House manuals, the daily brief and the live unit status macro need it. If you missed it, open the link again and add Confluence.
   - If the install dialog keeps spinning on **Installing...** for more than a couple of minutes, Host Desk may be installed in Jira only. Open **Atlassian Administration**, your site, **Connected apps**, **Host Desk**, **Connections**. If Confluence shows **Not connected**, press **Connect**.
3. In Jira, open **Apps** in the left sidebar, then **Host Desk**, then the **Setup** tab.
4. Press **Quick start** and wait about 40 seconds until all 5 steps show **OK**. Host Desk creates a Jira project (`HD`, or `HD2` if that key is taken), creates a Confluence space (`HOSTDESK`, or `HOSTDESK2` if taken), connects your Cleaning and Repairs teams (Teamwork Graph teams if you have them, otherwise your own account as the fallback, which is expected on a new site), loads 4 fictional properties (19 units) and 2.5 weeks of bookings around today, and checks every connection.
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
   - Create a Jira work item in the Host Desk project with summary `"Room 3 geyser not heating"` or `"Studio A5 AC cooling weak"`. In the **Create** dialog, check the space picker at the top left shows **HD**; on a new site it may default to another space.
   - Host Desk auto-triages it (`host-desk`, `guest-issue`, `unit-*`, urgency priority), assigns it to Repairs, posts the matching house manual passage as a comment, detects duplicates (commenting `"Looks like a duplicate of ..."` and linking it as `duplicates`), and flags 2nd+ faults of the same category in 30 days.
3. **Close a cleaning task:**
   - On **Today > Cleaning board**, press **Plan cleanings** if no tasks show yet. Quick start loads bookings but does not plan cleanings.
   - Open one of the `turnover` cleaning tasks it lists and transition it to **Done**.
   - Return to **Host Desk > Today** and **Activity**: the unit now shows **Ready**, arrival risk updates, and the Activity feed logs the completion.
4. **Check the Manual tab:**
   - Open **Host Desk > Manual** to see unanswered guest questions: ones asked in Rovo Chat (such as *"Is there a hairdryer in Deodar?"*), and new guest issues the manual only partly covers (thing to try 2's *"Studio A5 AC cooling weak"* appears here). Press **Refresh** if a new one doesn't show yet. This works without Rovo.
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
   - Urgent escalation: an urgent guest issue still in To Do after 2 hours (change it in **Setup**) gets a comment, moves to Highest priority and shows as **Escalated** in red on Today, on the gadget and on the macro. **Setup > Check urgent issues now** runs the same check without waiting for the hourly trigger. The shortest setting is 1 hour, so on freshly loaded sample data it reports that nothing has waited long enough; the demo video shows an escalated issue at 0:29.

## Optional: Connect an external MCP client

Host Desk exposes all 9 actions as tools through its Forge `rovo:mcp` server: `find-answer`, `log-guest-issue`, `plan-turnovers`, `today-summary`, `find-free-units`, `move-guest`, `add-to-manual`, `request-manual-answer` and `manual-gaps`.

1. In **Atlassian Administration**, enable external Rovo MCP access for your organization/site.
2. Connect your MCP client (Claude Desktop, Claude Code, Cursor, etc.) to `https://mcp.atlassian.com/forge/<appId>` (using the `app.id` UUID from `manifest.yml`) and complete the Atlassian sign-in prompt.
3. Optionally load the skill file at [public-skill/host-desk/SKILL.md](../public-skill/host-desk/SKILL.md) (see [public-skill/README.md](../public-skill/README.md) for setup notes and example prompts).

## Resetting

**Setup > Remove all sample data** clears everything Host Desk created. In a new Jira business project even site admins often lack the **Delete issues** permission, so Host Desk then closes its sample work items and removes its labels instead of deleting them. Either way, pressing **Quick start** again rebuilds a clean demo.
