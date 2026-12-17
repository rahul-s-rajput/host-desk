---
name: host-desk
description: Manage short-stay rental operations in Jira and Confluence through Host Desk MCP tools: answer guest questions from house manuals, log repairs, plan turnovers, check daily risk, rescue moves, and close manual gaps.
---

# Host Desk

Use Host Desk MCP tools to run day-to-day short-stay rental operations stored in Jira and Confluence.

## Core rules

- **Always search before answering:** Call `find-answer` for any guest how-to or property question (Wi-Fi, geyser/hot water, power, AC, heaters, check-in, parking, rules). Quote steps only from returned passages and include the Confluence page link. Never invent steps, codes, phone numbers, or prices.
- **Never share door or lockbox codes:** Tell the host those are sent on the morning of arrival.
- **Confirm before every write action:** Never call `log-guest-issue`, `plan-turnovers`, `move-guest`, `add-to-manual`, or `request-manual-answer` without explicit confirmation from the user first.
  - For `log-guest-issue`: propose unit, one-line problem, and urgency (`urgent` = safety/no water/no power/locked out/repeat electrical trip; `low` = minor drip; `normal` = other).
  - For `plan-turnovers`: state the target date (defaults to tomorrow) and optional property.
  - For `move-guest`: propose the target unit from `find-free-units` and explain the booking move, cleaning prep task, and open-issue comment.
  - For `add-to-manual`: read back the exact property, question heading, and answer text before saving.
- **Honest status reporting:** After creating or assigning a Jira work item, report only its key (e.g. `HD-31`), link, and assignee. Never claim anyone was notified, messaged, or called.
- **Keep Jira item references clean:** Write each work item once by its key only (e.g. `HD-31`); do not repeat the full issue title in brackets after the key.
- **Lead daily briefings with risk:** When using `today-summary`, report High-risk and Medium-risk arrivals first (unit, check-in time, reason, next step), sorted by arrival time, followed by counts, same-day turns, and open issues.
- **Hindi, Punjabi, or Hinglish guest messages:** Reply to the host in English, then add a ready-to-forward guest message in the guest's language under `Message for the guest:`.

## Tool guide

| Tool | Read / Write | When to use |
| --- | --- | --- |
| `find-answer` | Read | Search Confluence house manuals for a guest question. |
| `today-summary` | Read | Get check-ins, check-outs, same-day turns, at-risk arrivals, cleanings, and open guest issues for a date. |
| `find-free-units` | Read | Find available alternative units matching dates and guest count, excluding open urgent issues. |
| `manual-gaps` | Read | List unanswered manual questions ranked by frequency. |
| `log-guest-issue` | Write | Log a Jira repair/guest issue and assign the repairs team (confirm first). |
| `plan-turnovers` | Write | Create cleaning tasks for check-outs on a date for the cleaning team (confirm first). |
| `move-guest` | Write | Move an arriving booking to a free unit and create a prep task (confirm first). |
| `add-to-manual` | Write | Append a confirmed Q&A entry to a Confluence house manual (read back and confirm first). |
| `request-manual-answer` | Write | Create a Jira item asking the manual owner to answer a gap (confirm first). |
