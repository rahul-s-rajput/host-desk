---
trigger: glob
globs: "src/actions/**, src/lib/**, src/resolvers/**, src/sample/**, src/index.ts, manifest.yml"
---

# Forge backend conventions

- Handlers in `manifest.yml` use `index.<exportName>`. Every new handler must be exported from `src/index.ts`.
- Action handler signature: `(payload, context)`. Inputs arrive on `payload` by input name. Read the user's account id from `context`, never from inputs, because the model can make inputs up.
- Action `actionVerb` is one of GET, CREATE, UPDATE, DELETE, TRIGGER. Reads use GET. Anything that creates a Jira work item or a Confluence page uses CREATE, and the agent prompt asks the user to confirm first.
- Action input `type` is one of string, integer, number, boolean. Keep inputs few and optional where possible, and describe each one so the agent knows when to fill it.
- Keep action results well under 1 MB and fast (aim for under 10 seconds). Rovo gives up on slow actions.
- Jira search uses `GET /rest/api/3/search/jql`. The old `/rest/api/3/search` endpoint is retired.
- Confluence: v2 for pages and spaces, v1 only for CQL search (`/wiki/rest/api/search`) and labels.
- Teamwork Graph is Preview. Calls go through `src/lib/teams.ts`, which always falls back to people picked in Setup.
- KVS: `kvs.get/set/delete` and `kvs.query().where('key', WhereConditions.beginsWith(prefix))`. Page with `.cursor(nextCursor)`.
- After adding a scope: `forge deploy`, then `forge install --upgrade`.
