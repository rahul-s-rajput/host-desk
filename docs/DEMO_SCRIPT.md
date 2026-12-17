# Demo video script (about 3 minutes)

Presentation is 20% of the score. Show the real app on the demo site, end to end. No real guest names, phone numbers or booking details: only the sample data.

Before recording: Clear sample data, then Load sample rentals the same day, so "today" and "tomorrow" in the data match the recording. Close other tabs. Zoom the browser to 110% so text reads on YouTube.

| Time | On screen | What you say (roughly) |
| --- | --- | --- |
| 0:00 to 0:25 | A photo or two of the rooms (no people), then a blurred WhatsApp group | "My mother runs a four-room homestay in Mohali with two partners. Guests message at night, cleaners need to know which rooms turn over, and the fixes live in someone's head. Small hosts and property managers everywhere run like this." |
| 0:25 to 0:50 | Jira, Apps, Host Desk, Setup tab. Project and space already picked. Press Load sample rentals | "Host Desk turns Jira and Confluence into the front desk. Here's a small Tricity property manager: four properties, 19 units, from that homestay to cottages in Kasauli. One button loads bookings and a house manual for each property." |
| 0:50 to 1:05 | Today tab: the counts, check-outs with the same-day turn lozenge, open guest issues | "This is the day at a glance across every property: who leaves, who arrives, what's still broken." |
| 1:05 to 1:50 | Rovo Chat, Host Desk agent: "Guest in Room 2 says the geyser isn't heating" | "At 11 PM a partner asks the agent. It finds the answer in the homestay's house manual, including that Room 2's switch is behind the bathroom door." Say "Log it as urgent". "It asks first, then logs a work item for the repairs team and assigns the next person." Click the key to show the work item. |
| 1:50 to 2:20 | "Plan tomorrow's cleanings", say yes | "Tomorrow has about ten check-outs. One sentence makes a cleaning task for each, split across the housekeeping team from the Teamwork Graph, and flags Studio A3, where the next guest arrives the same afternoon." Back to the Today tab, Tomorrow: the cleaning tasks are listed. |
| 2:20 to 2:45 | Claude Desktop or Claude Code connected to the Host Desk MCP server: "What's happening at the properties tomorrow?" | "One partner never opens Jira. They ask their own AI assistant through Host Desk's MCP server, and get the same answer from the same data, with their own permissions." |
| 2:45 to 3:00 | Simple slide: Rovo agent, MCP server, Teamwork Graph, Jira, Confluence | "Host Desk is for small hosts up to managers with a hundred units. Next: importing Airbnb calendars and a guest portal in Jira Service Management. Built on Forge, with a Rovo agent, an MCP server and the Teamwork Graph." |

If the external MCP scene isn't working, show the four Host Desk tools inside a Rovo Studio agent instead (cut list item 3).

## Screenshots for Devpost (3 to 5)

1. Today tab with counts and the same-day turn lozenge.
2. Rovo Chat answer for the geyser question, with the work item key.
3. Cleaning tasks for tomorrow on the Today tab, or the Jira list filtered by the `turnover` label.
4. The MCP answer in Claude.
5. One house manual page in Confluence.
