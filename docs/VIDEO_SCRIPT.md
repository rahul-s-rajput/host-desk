# Host Desk: 3-minute demo video script

Keep the browser zoomed to 110% and close unrelated tabs. Clear sample data before recording if you want a fresh run, then load sample rentals on the day of recording so today and tomorrow match the calendar.

## 0:00 to 0:25 - Problem and intro

**On screen:** Title card or Jira home before opening Host Desk.

**Say:**
"Small short-stay hosts and property managers run guest support, repairs and cleaning out of chat messages and memory. When a guest messages late at night about a broken geyser, or cleaners need to know which rooms turn over tomorrow, everyone sees a different piece of the picture. Host Desk turns Jira and Confluence into a single front desk for short-stay rentals."

## 0:25 to 0:55 - Setup tab

**On screen:** Jira -> Apps -> Host Desk -> **Setup** tab. Show the picked Jira project, Confluence space, cleaners and repairs people (or team links), and press **Load sample rentals**.

**Say:**
"In Setup, an admin picks a Jira project, a Confluence space, and the cleaning and repairs teams from Teamwork Graph or direct user pickers. Clicking Load sample rentals loads a fictional 4-property, 19-unit portfolio with two and a half weeks of bookings, four Confluence house manuals and two open sample issues."

## 0:55 to 1:20 - Today tab

**On screen:** Switch to the **Today** tab. Show the summary counts, Check-outs (pointing out the Same-day turn badge), Check-ins and Open guest issues. Toggle between Today and Tomorrow.

**Say:**
"The Today tab gives the whole team one view of what is happening across all properties: who is checking out, who is checking in, which units have a same-day turnover, and which guest issues are still open."

## 1:20 to 2:10 - Rovo Chat: geyser question for Mohali Homestay Room 2

**On screen:** Open Rovo Chat and select the **Host Desk** agent. Ask:
`Guest in Mohali Homestay Room 2 says the geyser isn't heating`

Show the agent's answer quoting the three steps from the Confluence manual (including that Room 2's switch is inside the bathroom, behind the door) and the page link.

**Say:**
"When a guest in Mohali Homestay Room 2 says the geyser is not heating, the host asks the Host Desk Rovo agent. It calls find-answer, searches the Mohali Homestay house manual in Confluence, and returns the exact steps, including that Room 2's switch is inside the bathroom behind the door, along with the link to the page."

## 2:10 to 2:35 - Logging the issue as urgent

**On screen:** When the agent asks to confirm or when you reply:
`Yes, log it as urgent`

Show the reply with the created Jira work item key, link and assignee. Click the work item key to show it in Jira.

**Say:**
"Because it might be an electrical fault, the host confirms to log it as urgent. Host Desk calls log-guest-issue, creates the Jira work item with unit and urgency labels, and assigns it to the next person on the repairs team. It reports the exact work item key and assignee."

## 2:35 to 3:00 - Plan cleanings and closing

**On screen:** In Rovo Chat, ask:
`Plan tomorrow's cleanings`
Confirm when the agent asks. Show the returned list of cleaning tasks, pointing out the same-day turnover on Studio A3. Switch back to the **Today** tab (Tomorrow) to show the tasks listed.

**Say:**
"Finally, one message plans tomorrow's cleanings. Host Desk checks every check-out, creates one Jira task per unit assigned across the cleaning team, and flags Studio A3 as a same-day turnover. The same four actions also run over Host Desk's Rovo MCP server for external AI clients. Next up: iCal calendar imports and a Jira Service Management guest portal."
