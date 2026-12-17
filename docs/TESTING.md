# Host Desk Clean-Install Test Script

Run each line in order on a fresh Jira + Confluence install before tagging or demoing:

1. Install app in Jira and Confluence on the test site (`forge install -d` or install link) and verify `Apps > Host Desk` opens without errors.
2. Open `Setup`, press `Quick start`, and verify all 5 steps (Project, Space, Teams, Sample rentals, Check connections) finish green with Jira, Confluence, and team checks `OK`.
3. Open `Today`, verify metrics (`Occupied tonight`, `Check-outs`, `Check-ins`, `Same-day turns`, `Open guest issues`), `Week ahead` chart, `At-risk arrivals` (Studio A5 High risk before Oak Medium/Low), and `Repeat faults (last 30 days)` showing `3x AC` on Studio A5.
4. Click `Yesterday`, `Today`, `Tomorrow`, the date picker, and the property filter on `Today` and verify each refreshes cleanly.
5. In `Today > At-risk arrivals`, click `Move guest to Studio A2` on Studio A5, confirm in the modal, and verify Studio A5 drops out of At-risk arrivals, a prep task is created for Cleaning, and the Activity tab logs `guest-moved`.
6. Open `Rovo Chat > Host Desk`, run *"What needs attention before today's check-ins?"*, confirm it leads with High-risk then Medium-risk arrivals and uses Jira keys only (no bracketed titles).
7. Run *"Guest in Room 2 says the geyser isn't heating"*, verify steps come strictly from Mohali Homestay's manual with a page link and no invented codes.
8. Paste a Hinglish or Hindi guest message (e.g. *"Room 2 mein geyser kaam nahi kar raha hai"*), verify English reply to host plus a `Message for the guest:` block.
9. Confirm logging an urgent issue when asked (`log-guest-issue`), verify the Jira item is created, assigned to Repairs, priority `High`, and agent says it logged and assigned (never "notified/messaged/called").
10. Call `log-guest-issue` again for the same unit and fault category (e.g. Room 2 hot water), verify it comments on the existing open item and returns its key instead of creating a duplicate.
11. Create a Jira task manually in the Host Desk project mentioning `Room 2` and `geyser` (not labelled `host-desk`), wait for `onIssueCreated`, and verify it auto-triages, posts a manual comment with clickable Confluence link, links `"duplicates <key>"` to the open Room 2 hot-water issue, and does not inflate Repeat faults count.
12. Create a non-duplicate 2nd issue in a unit for the same category within 30 days, verify the `repeat-fault` label and `"2nd ... fault in ... in 30 days"` sentence appear in Jira and the Today `Repeat faults` card.
13. Transition a cleaning task to `Done` in Jira, return to `Today` and `Activity`, verify the unit shows `Ready` and Activity logs `unit-ready`.
14. Ask Rovo *"Is there bike parking at Oak?"* and *"Can guests use the washing machine at Oak?"*, open `Manual` tab, and verify both appear as `open` gaps.
15. Press `Ask page owner` on one gap, verify a `manual-gap` Jira item is created and the Manual tab shows `asked owner` with a clickable link to the key; move that Jira item to `Done` and confirm the gap stays `asked owner` until an answer is added.
16. Enter an answer and press `Add to manual`, verify it appends to the Confluence page, updates the KVS fallback, marks the gap `answered`, and Rovo immediately answers that question next time.
17. Press `Run morning routine now` on `Today` or `Setup`, verify cleanings are planned, high-risk arrival issues get an arrival-time comment, no raw URL appears in the toast, and clicking `Daily brief` opens the Confluence page under `Daily briefs`.
18. Open `today-summary` in Rovo and confirm it includes the Daily brief link.
19. Open a tagged Jira guest issue and a cleaning task, check the `Host Desk` issue panel for current stay (`Checks out today` when checking out today), single matching manual snippet, recent unit faults, and `Mark ready` action.
20. Verify the Setup toggles (`Enable morning routine`, `Auto-plan cleanings`, hour select `00:00`–`23:00`) save via `Save settings`, and after waiting >= 5 minutes post-deploy check `forge logs` to verify hourly `morningRoutine` runs and respects IST (`Asia/Kolkata`) + `routine:<date>` lock.
21. Open `Setup`, press `Remove all sample data`, confirm in the modal, and verify KVS sample keys, Host Desk Jira sample/turnover/move/manual-gap items, and Host Desk Confluence pages are deleted while `settings` and non-Host Desk items stay untouched.
22. On `Today`, verify the `Unit board` shows all 19 units grouped by property with state counts, and clicking a tile opens the unit modal (guest tonight, arrival, cleaning task link, open issues, manual link).
23. Add the `Host Desk today` gadget to a Jira dashboard, verify the counts match `Today`, and `Open Today` opens the Host Desk page.
24. Open each house manual in Confluence and verify the `Host Desk unit status` macro sits under the first paragraph and shows only that property's units, with no guest names.
25. Log an urgent guest issue, set `Escalate after 1 hour` in Setup, and after the next hourly run verify the issue has the `escalated` label, Highest priority, an escalation comment by the app, and a red `Escalated` banner on Today and the gadget. Set it back to 2 hours.
26. Press `Load sample rentals` twice in a row and verify `Today` shows no overlapping stays (each unit has at most one guest tonight) and each manual still has exactly one unit status macro.
