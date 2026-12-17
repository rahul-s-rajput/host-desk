# Host Desk privacy policy

Last updated: 17 December 2026

Host Desk is an Atlassian Forge app for short-stay rental operations in Jira and Confluence. It is built by Rahul Singh Rajput as an entry for Atlassian Codegeist 2026.

## Where your data is

Host Desk runs entirely on Atlassian's Forge platform. It has no servers of its own and makes no calls to any service outside Atlassian. It does not use Forge LLMs or any third-party AI service. Rovo, Atlassian's own AI, writes the agent's replies.

Everything Host Desk keeps stays on your Atlassian site:

- **Forge storage** for the app: properties, units, bookings, cleaning task links, unit readiness, manual gaps, settings and a short activity log (the newest 300 entries).
- **Jira work items** that Host Desk creates or updates in the project you choose: guest issues, cleaning tasks, prep tasks and manual follow-ups.
- **Confluence pages** that Host Desk creates or updates in the space you choose: house manuals, daily briefs and the live unit status macro.

## Personal data

Host Desk stores Atlassian account IDs only, never names, email addresses or other profile data. It keeps them in these places:

- the cleaners and repairs people picked in Setup,
- cached members of the Cleaning and Repairs teams from Teamwork Graph,
- the assignee of each cleaning task it created,
- the person who closed a cleaning task, as part of marking a unit ready.

Names you see in Host Desk are looked up from Atlassian when the screen loads and are not stored.

Host Desk does not need guest personal data. The sample rentals use fictional guest labels such as "Aditi H.". If you enter real bookings, keep guest details to what your team needs.

## Account changes and deletion

Once a day Host Desk reports the account IDs it stores to Atlassian through the Forge Privacy API. If Atlassian reports that an account has been closed, Host Desk erases that account ID everywhere it is stored.

An admin can remove all Host Desk data from **Setup > Remove all sample data**. That clears Host Desk's Forge storage (apart from settings), deletes its Confluence pages, and deletes its Jira work items (or closes them and removes Host Desk's labels where Jira does not allow deleting). When the app is uninstalled, Atlassian soft-deletes its Forge storage and keeps it for 28 days, so the installation can be recovered on request, then deletes it under Atlassian's data retention policy.

## Access

Host Desk acts with the permissions of the person using it, so people only see Jira and Confluence data they can already open. Background jobs (Jira event triggers and the hourly and daily schedules) run as the app and only act on Host Desk's own work items, pages and storage, in the project and space chosen in Setup.

## Contact

Questions about this policy: rahul.s.rajput016@gmail.com
