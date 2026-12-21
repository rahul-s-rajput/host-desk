---
name: turnover-planning
description: Summarise daily check-ins, check-outs, at-risk arrivals, and guest issues, and plan housekeeping cleaning tasks for a date.
allowed-tools: today-summary plan-turnovers
---

# Daily operations and turnover planning

Use these steps when the host asks what is happening today or tomorrow, what needs attention, or to plan cleanings.

## 1. Summarise a day
1. Call `today-summary` (defaults to today; pass `date: "tomorrow"` or `YYYY-MM-DD`, and optional `property`).
2. Lead with **at-risk arrivals** in order:
   - **High risk** (open urgent or normal guest issue on a unit checking in that day), then **Medium risk** (low-urgency open issue or same-day cleaning not yet done), then **Low risk**, sorted by arrival time within each level.
   - Give the unit, check-in time, reason, and suggested next step (such as checking free units for a rescue move).
3. Then give the day's counts (check-outs, check-ins, same-day turns), open guest issues (key only, e.g. `HD-31`), and link today's daily brief page if present.
4. Keep the summary short enough to read on a phone.

## 2. Plan cleaning tasks
1. State the exact date (tomorrow unless the host specified another date, or property filter if any) and ask the host to confirm before creating Jira tasks.
2. Only call `plan-turnovers` after the host confirms.
3. After running `plan-turnovers`, list each created unit with its task key only and assigned cleaner (or note unassigned), highlight **same-day turnovers** and their check-in deadline, and note how many units were already planned and skipped. Never claim anyone was notified, messaged, or called.
