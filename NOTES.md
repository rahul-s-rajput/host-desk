# Notes: sources, what's unconfirmed, what to check first

Written 14 Dec 2026. **None of this code has been deployed or run on Forge.** It typechecks against `@forge/api` 8.6.0, `@forge/react` 12.6.1, `@forge/kvs` 2.1.4 and `@forge/resolver` 2.0.2, and the sample data and manual search were run locally (19 units, 127 bookings, no overlapping stays, the geyser question ranks the right section first). Everything that talks to Jira, Confluence, Rovo or the Teamwork Graph is untested.

## Check these first, in this order

1. **Confluence from a Jira app.** One Codegeist 2026 builder got `401 scope does not match` calling Confluence from a Jira-required app with Confluence optional, even after reinstalling ([forum, Dec 2026](https://community.developer.atlassian.com/t/codegeist-2026-jira-required-app-gets-401-scope-does-not-match-calling-confluence-as-the-app/104572)). No confirmed fix. Run **Check connections** on the Setup tab straight after the first install. If Confluence fails both ways, find-answer still works from the copy of each manual saved in Forge storage, but the "answers from your Confluence" story gets weaker. Options then: install with Confluence as the required app and move the screen to `confluence:globalPage`, or keep the stored copy for the demo and say so.
2. **`forge lint`** output on the manifest (scopes, module properties, `app.compatibility`).
3. **Jira issue type.** `pickIssueType` uses `/rest/api/3/issue/createmeta/{project}/issuetypes` and picks "Task". Team-managed projects may name types differently.
4. **Confluence page create** (v2 `POST /wiki/api/v2/pages`) and labels (v1 `POST /wiki/rest/api/content/{id}/label`).
5. **Rovo actions with `actionVerb: CREATE`.** A community post found non-GET actions less reliable in chat. If the agent won't call log-guest-issue or plan-turnovers, try `GET` for those two and keep the confirmation in the prompt.
6. **Teamwork Graph members query** (`src/lib/teams.ts`), see below.
7. **UserPicker with `isMulti`** in Setup: the onChange value shape for multi select isn't documented; the code handles an array or a single user.

## Doc pages used (read 13 to 14 Dec 2026)

| Topic | Page | What the code relies on |
| --- | --- | --- |
| Rovo agent | [rovo:agent](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/) | key, name, description, prompt as `resource:<key>;<path>`, conversationStarters, actions, followUpPrompt |
| Actions | [action](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/) | module name `action`; function, actionVerb (GET, CREATE, UPDATE, DELETE, TRIGGER), description, inputs with title, type, required, description; handler gets `(payload, context)`; read accountId from context |
| MCP server | [rovo:mcp](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/) | key, name (30 chars max), tools = action keys; one per app; Preview; external URL `https://mcp.atlassian.com/forge/<appId>`; off by default until an admin turns it on |
| MCP tutorials | [hello world Rovo MCP](https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/), [read Jira issues with a Rovo MCP tool](https://developer.atlassian.com/platform/forge/read-jira-issues-with-a-rovo-mcp-tool/) | runtime `nodejs24.x`; Rovo Studio test steps; `asUser()` from external clients needs app consent (known issue) |
| Global page | [jira:globalPage](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-global-page/) | resource, resolver.function, `render: native`, title; one per app |
| UI Kit | [Tabs](https://developer.atlassian.com/platform/forge/ui-kit/components/tabs), [UI Kit](https://developer.atlassian.com/platform/forge/ui-kit/) | component names and props were also checked in the `@forge/react` 12.6.1 type definitions |
| Storage | [KVS API](https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/) | `kvs.get/set/delete`, `kvs.query().where('key', WhereConditions.beginsWith()).limit().cursor().getMany()`, scope `storage:app` |
| Teamwork Graph | [Call the API](https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/), [curated queries](https://developer.atlassian.com/platform/teamwork-graph/curated-queries/) | `api.asUser().requestTeamworkGraph(query, variables, operationName)` (signature from the `@forge/api` 8.6.0 types); curated `atlassianTeamMembers(teamAri, first <= 25, after)`; scopes `read:graph:team:atlassian`, `read:graph:user:atlassian`; missing scopes return empty, not errors |
| Teamwork Graph gotchas | [community post](https://community.developer.atlassian.com/t/reading-the-teamwork-graph-api-from-a-forge-rovo-agent-the-failures-that-return-http-200-or-an-empty-list/103629) | operation names like `company_operation`; HTTP 200 with errors; 25 rows a page; Rovo gives up after about 20 seconds |
| Two products | [app compatible with Confluence and Jira](https://developer.atlassian.com/platform/forge/build-an-app-compatible-with-confluence-and-jira/) | `app.compatibility.<product>.required`; install in the required product first |
| Demo site | [provision a demo site](https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/) | `forge site provision`, `forge install -d`, 90 days, one per developer |
| Forge docs MCP | [Forge MCP server](https://developer.atlassian.com/platform/forge/ai-development-toolkit/forge-mcp/) | `https://mcp.atlassian.com/v1/forge/mcp`, remote HTTP |
| Antigravity rules | [Rules](https://antigravity.google/docs/rules) | `AGENTS.md` always on; `.agents/rules/*.md` need frontmatter with `trigger` (always_on, model_decision, glob, manual), else silently dropped; 24 KB per file |
| Antigravity MCP | [MCP](https://antigravity.google/docs/mcp) | workspace `.agents/mcp_config.json` or global `~/.gemini/config/mcp_config.json`; remote servers use `serverUrl` |

## Not confirmed

- **Teamwork Graph team ARI format.** The code builds `ari:cloud:identity::team/<teamId>` from the id in the team's URL. Not shown in the docs.
- **Teamwork Graph member node shape.** The query asks for `... on AtlassianUser { id }` and takes the account id from the end of the user ARI. The docs don't show the returned type. Check in the playground (`https://<site>.atlassian.net/gateway/api/graphql/twg`) and fix `MEMBERS_QUERY`.
- **`app.compatibility` with Confluence optional.** The docs page only shows the required case; the optional syntax here (`confluence: required: false`) matches what other Codegeist builders posted.
- **`forge install --product confluence`.** I couldn't confirm the flag name; `forge install --help` will say.
- **Confluence scopes.** The manifest lists classic scopes (for the v1 search and label calls) and granular scopes (for v2 pages and spaces). `forge lint` should say if any are missing or unneeded.
- **Forge docs MCP server in Antigravity.** Atlassian's page lists Rovo Dev, Cursor, VS Code, Claude Code and Codex, not Antigravity. Antigravity supports remote servers with `serverUrl`, so it should work, but it may ask for an Atlassian sign-in.
- **`app.rovo` metadata.** The rovo:mcp page says that from 5 Jan 2027 apps with `rovo:mcp` must also define `app.rovo` metadata, or later deploys may be blocked. I couldn't find its syntax. It doesn't affect deploys before 22 Dec. Don't redeploy production during judging anyway.
- **Antigravity workflows folder.** Not on the rules page, so the build order is a rule file plus BUILD_ORDER.md instead.

## Testing the MCP tools in Rovo Studio (no admin toggle needed)

From the "read Jira issues with a Rovo MCP tool" tutorial: Jira, **Ask Rovo**, open the agent picker, **Create agent**, **skip to manual step**, **Tools**, **Add tools**, **Connected apps**, pick Host Desk, select the four tools, **Add**, name it, **Publish**. Then ask it something.

## Testing from an external client (Preview)

1. Atlassian Administration, **Apps**, **Sites**, your site, **Connected apps**, Host Desk, turn on the tools under **Tools**.
2. The endpoint is `https://mcp.atlassian.com/forge/<appId>`, where `<appId>` is the part of `app.id` after `ari:cloud:ecosystem::app/`.
3. Claude Code: `claude mcp add --transport http host-desk https://mcp.atlassian.com/forge/<appId>`, then `/mcp` to sign in. Claude Desktop: add it as a custom connector with the same URL.
4. If calls fail after consent, it's probably the known `asUser()` consent issue: check Connected apps in your Atlassian account settings for a Host Desk entry.

## Design choices worth knowing

- **One logic path.** Agent, MCP and the Today screen call the same `*Core` functions.
- **No AI in the app.** find-answer ranks manual sections with keywords and synonyms (geyser = hot water, Wi-Fi = internet, and so on). Rovo writes the reply. ₹0, nothing leaves Atlassian.
- **Fallbacks everywhere.** Manuals: Confluence, then the KVS copy. People: Teamwork Graph, then Setup picks, then unassigned. The demo can't fully die on one Preview API.
- **Safe to press twice.** Sample load reuses pages by title and skips sample issues if open ones exist. plan-turnovers skips units already planned for that date.
- **Sample bookings move with the calendar.** They're generated around the day you press the button, with forced stays so the script always works: a guest in Room 2 today, and Room 1, Studio A3, Suite 4 and Deodar checking out tomorrow (A3 has an arrival the same day). Random stays fill the rest, so expect around 10 check-outs on the day after loading.
- **Writes are sequential.** Loading the sample makes about 130 KVS writes one after another. If the resolver times out, switch to the KVS batch API ([kvs batch](https://developer.atlassian.com/platform/forge/storage-reference/kvs-batch/)) or split the load into two calls.
