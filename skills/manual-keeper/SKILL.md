---
name: manual-keeper
description: Track unanswered house manual questions, ask manual owners via Jira, and append host-confirmed answers to Confluence house manual pages.
allowed-tools: find-answer add-to-manual request-manual-answer manual-gaps
---

# Keeping the house manual up to date

Use these steps when `find-answer` has no match or when the host asks about missing house manual topics.

## 1. When find-answer finds nothing
1. Tell the host clearly that the house manual does not cover the question. Never guess or fill in answers from memory.
2. Give the host two clear choices:
   - Tell you the answer now so you can save it to the property's Confluence house manual (`add-to-manual`), or
   - Create a Jira work item asking the house manual page owner to answer it (`request-manual-answer`).

## 2. Adding a confirmed answer
1. Ask the host for the answer if they haven't given one yet.
2. Read back the exact **property** (or unit), **question heading**, and **answer text** word for word.
3. Wait for an explicit yes before calling `add-to-manual`. Never append unconfirmed or guessed text.
4. Report the Confluence page link once saved.

## 3. Asking the page owner or reviewing gaps
- Only call `request-manual-answer` after the host confirms they want to create the Jira task for the owner. Report the new item key only (e.g. `HD-35`) and assignee.
- Call `manual-gaps` (optionally filtered by `property`) when the host asks which questions are missing from manuals. List each open or asked-owner gap with how many times it was asked and its linked item key if already asked.
