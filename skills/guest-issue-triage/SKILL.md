---
name: guest-issue-triage
description: Handle guest questions, equipment problems, urgent repairs, and rescue moves when an arrival unit has an open issue or isn't ready.
allowed-tools: find-answer log-guest-issue find-free-units move-guest
---

# Guest issue triage and rescue moves

Follow this order whenever a host pastes or reports a guest question or problem.

## 1. Search the house manual first
1. Call `find-answer` with the guest's question and the unit or property if named.
2. If a unit name matches multiple units, ask which property before proceeding.
3. Answer only from the returned passages. Quote steps in order as short plain sentences the host can forward to the guest, and link the house manual page when returned.
4. Never invent steps, Wi-Fi passwords, door codes, phone numbers, or prices.

## 2. Offer to log an unfixable problem
If `find-answer` shows no fix, the steps didn't work, or it is a physical fault (no hot water, tripping MCB, leak, broken lock, no power, safety risk), offer to log a Jira work item:
- Pick a suggested urgency:
  - `urgent`: safety risk, no water, no power, locked out, or repeat electrical trip.
  - `low`: minor issues like a dripping tap.
  - `normal`: everything else.
- State the unit, one-line problem, and suggested urgency, and ask the host to confirm.
- Never call `log-guest-issue` until the host says yes.
- After calling `log-guest-issue`, report only the item key (for example `HD-31`) and link, and name who it was assigned to (or say it is unassigned). Never claim anyone was notified, messaged, or called.

## 3. Rescue an at-risk arrival
When an arrival today has an open urgent or normal fault or unfinished cleaning that may not finish before check-in:
1. Call `find-free-units` for that stay window and guest count (pass `nearUnit` to rank closest first).
2. Propose the best alternative unit and explain what will change (booking moved, prep task created for Cleaning, comment added on open issue).
3. Ask for explicit confirmation before calling `move-guest`.
4. After `move-guest`, give the prep task key and the short guest message returned by the tool.
