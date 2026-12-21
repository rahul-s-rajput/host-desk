// Jira REST calls. All calls run as the user (asUser) so Jira permissions apply.
// If external MCP calls fail after sign-in, it is usually the asUser() consent:
// check Connected apps in the Atlassian account settings for a Host Desk entry.
//
// Docs: https://developer.atlassian.com/cloud/jira/platform/rest/v3/
//   POST /rest/api/3/issue
//   GET  /rest/api/3/search/jql   (the older /rest/api/3/search was retired)
//   GET  /rest/api/3/issue/createmeta/{projectIdOrKey}/issuetypes
//   GET  /rest/api/3/project/search

import api, { route } from '@forge/api';
import type { Settings } from './types';
import { inGroups } from './pool';

export class HostDeskError extends Error {}

async function jira(path: ReturnType<typeof route>, init?: { method?: string; body?: string }, asAppMode = false) {
  const client = asAppMode ? api.asApp() : api.asUser();
  const res = await client.requestJira(path, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HostDeskError(`Jira ${res.status}: ${text.slice(0, 300)}`);
  }
  // Some writes (issueLink 201, issue PUT 204) return an empty body.
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

/** Plain text to Atlassian Document Format; converts [label](https://...) into clickable ADF links. */
export function adf(text: string) {
  const inline = (para: string) => {
    const nodes: any[] = [];
    const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(para)) !== null) {
      if (m.index > last) nodes.push({ type: 'text', text: para.slice(last, m.index) });
      nodes.push({
        type: 'text',
        text: m[1],
        marks: [{ type: 'link', attrs: { href: m[2] } }],
      });
      last = m.index + m[0].length;
    }
    if (last < para.length) nodes.push({ type: 'text', text: para.slice(last) });
    return nodes.length ? nodes : [{ type: 'text', text: para }];
  };

  return {
    type: 'doc',
    version: 1,
    content: text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => ({ type: 'paragraph', content: inline(p) })),
  };
}

export async function listProjects(): Promise<{ key: string; name: string }[]> {
  const data = await jira(route`/rest/api/3/project/search?maxResults=50&orderBy=name`);
  return (data?.values ?? []).map((p: any) => ({ key: p.key, name: p.name }));
}

/** Picks "Task" if the project has it, else the first standard (non sub-task) type. */
export async function pickIssueType(projectKey: string, asAppMode = false): Promise<string> {
  const data = await jira(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`, undefined, asAppMode);
  const types: any[] = data?.issueTypes ?? data?.values ?? [];
  const standard = types.filter((t) => !t.subtask);
  const task = standard.find((t) => String(t.name).toLowerCase() === 'task');
  const chosen = task ?? standard[0];
  if (!chosen) throw new HostDeskError(`No issue types found in project ${projectKey}.`);
  return chosen.name;
}

export type JiraPriorityName = 'Highest' | 'High' | 'Medium' | 'Low';

export function priorityNameForUrgency(urgency?: string): JiraPriorityName {
  if (urgency === 'urgent') return 'High';
  if (urgency === 'low') return 'Low';
  return 'Medium';
}

let cachedPriorities: Map<string, string> | undefined;

/** Looks up Jira priority id by name via GET /rest/api/3/priority. Never hardcodes ids. */
export async function priorityIdFor(name: JiraPriorityName, asAppMode = false): Promise<string | undefined> {
  try {
    if (!cachedPriorities) {
      const res = asAppMode
        ? await api.asApp().requestJira(route`/rest/api/3/priority`, { headers: { Accept: 'application/json' } })
        : await api.asUser().requestJira(route`/rest/api/3/priority`, { headers: { Accept: 'application/json' } });
      if (!res.ok) return undefined;
      const list: any[] = await res.json();
      const map = new Map<string, string>();
      for (const p of list ?? []) {
        if (p?.name && p?.id) map.set(String(p.name).toLowerCase(), String(p.id));
      }
      cachedPriorities = map;
    }
    return cachedPriorities.get(name.toLowerCase());
  } catch {
    return undefined;
  }
}

export interface NewWorkItem {
  summary: string;
  description: string;
  labels: string[];
  assigneeId?: string;
  dueDate?: string; // YYYY-MM-DD
  priority?: JiraPriorityName;
}

export async function createWorkItem(
  settings: Settings,
  item: NewWorkItem,
  asAppMode = false,
): Promise<{ key: string; url: string }> {
  if (!settings.projectKey) throw new HostDeskError('No Jira project set. Open Host Desk > Setup and pick a project.');
  const issueTypeName = settings.issueTypeName ?? (await pickIssueType(settings.projectKey, asAppMode));
  const fields: Record<string, unknown> = {
    project: { key: settings.projectKey },
    issuetype: { name: issueTypeName },
    summary: item.summary.slice(0, 250),
    description: adf(item.description),
    labels: item.labels.map((l) => l.replace(/\s+/g, '-')),
  };
  if (item.dueDate) fields.duedate = item.dueDate;
  if (item.priority) {
    const pid = await priorityIdFor(item.priority, asAppMode);
    if (pid) fields.priority = { id: pid };
  }

  let created: any;
  try {
    created = await jira(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) }, asAppMode);
  } catch (e) {
    // Some projects hide Due date or Priority on the create screen. Retry without rejected fields.
    const msg = String(e);
    if ((fields.duedate && msg.includes('duedate')) || (fields.priority && msg.includes('priority'))) {
      if (msg.includes('duedate')) delete fields.duedate;
      if (msg.includes('priority')) delete fields.priority;
      created = await jira(route`/rest/api/3/issue`, { method: 'POST', body: JSON.stringify({ fields }) }, asAppMode);
    } else {
      throw e;
    }
  }

  if (item.assigneeId) {
    try {
      await jira(
        route`/rest/api/3/issue/${created.key}/assignee`,
        {
          method: 'PUT',
          body: JSON.stringify({ accountId: item.assigneeId }),
        },
        asAppMode,
      );
    } catch (e) {
      console.warn(`Could not assign ${created.key}: ${String(e)}`);
    }
  }
  return { key: created.key, url: `${await siteUrl(asAppMode)}/browse/${created.key}` };
}

/** Adds an ADF comment to a Jira work item as the current user or app. */
export async function addComment(issueKey: string, text: string, asAppMode = false): Promise<void> {
  await jira(
    route`/rest/api/3/issue/${issueKey}/comment`,
    {
      method: 'POST',
      body: JSON.stringify({ body: adf(text) }),
    },
    asAppMode,
  );
}

export interface StalledIssue {
  key: string;
  summary: string;
  created: string;
  labels: string[];
  priority?: string;
}

/**
 * Urgent Host Desk guest issues still in a To Do status category (nobody has
 * started them) and not yet escalated. Docs: GET /rest/api/3/search/jql.
 */
export async function urgentNotStarted(projectKey?: string, asAppMode = false): Promise<StalledIssue[]> {
  const parts = [
    'labels = host-desk',
    'labels = guest-issue',
    'labels = urgency-urgent',
    '(labels is EMPTY OR labels != escalated)',
    'statusCategory = "To Do"',
  ];
  if (projectKey) parts.unshift(`project = "${projectKey}"`);
  const jql = `${parts.join(' AND ')} ORDER BY created ASC`;
  const data = await jira(
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=25&fields=summary,labels,created,priority`,
    undefined,
    asAppMode,
  );
  return (data?.issues ?? [])
    .map((i: any) => ({
      key: String(i.key),
      summary: String(i.fields?.summary ?? ''),
      created: String(i.fields?.created ?? ''),
      labels: Array.isArray(i.fields?.labels) ? i.fields.labels.map(String) : [],
      priority: i.fields?.priority?.name ? String(i.fields.priority.name) : undefined,
    }))
    .filter((i: StalledIssue) => !i.labels.includes('escalated'));
}

/** Adds the `escalated` label and, when given, raises the priority. Docs: PUT /rest/api/3/issue/{key}. */
export async function markEscalated(issueKey: string, priorityId?: string, asAppMode = false): Promise<void> {
  const body: Record<string, unknown> = { update: { labels: [{ add: 'escalated' }] } };
  if (priorityId) body.fields = { priority: { id: priorityId } };
  await jira(route`/rest/api/3/issue/${issueKey}`, { method: 'PUT', body: JSON.stringify(body) }, asAppMode);
}

/** Links `newKey` as "duplicates" `existingKey` (and `existingKey` as "is duplicated by" `newKey`). Never throws. */
export async function linkDuplicateIssue(
  newKey: string,
  existingKey: string,
  asAppMode = false,
): Promise<boolean> {
  try {
    await jira(
      route`/rest/api/3/issueLink`,
      {
        method: 'POST',
        body: JSON.stringify({
          type: { name: 'Duplicate' },
          inwardIssue: { key: newKey },
          outwardIssue: { key: existingKey },
        }),
      },
      asAppMode,
    );
    return true;
  } catch (e) {
    console.warn(`linkDuplicateIssue failed (${newKey} -> ${existingKey}): ${String(e).slice(0, 150)}`);
    return false;
  }
}

/** Transitions a work item to the first transition whose destination statusCategory is "done". Never throws. */
export async function transitionToDone(issueKey: string): Promise<boolean> {
  try {
    const data = await jira(route`/rest/api/3/issue/${issueKey}/transitions`);
    const transitions: any[] = data?.transitions ?? [];
    const done = transitions.find((t) => String(t?.to?.statusCategory?.key ?? '').toLowerCase() === 'done');
    if (!done?.id) {
      console.warn(`transitionToDone: no "done" transition found for ${issueKey}`);
      return false;
    }
    await jira(route`/rest/api/3/issue/${issueKey}/transitions`, {
      method: 'POST',
      body: JSON.stringify({ transition: { id: done.id } }),
    });
    return true;
  } catch (e) {
    console.warn(`transitionToDone failed for ${issueKey}: ${String(e).slice(0, 200)}`);
    return false;
  }
}

export interface OpenIssue {
  key: string;
  summary: string;
  status: string;
  assignee?: string;
  assigneeId?: string;
  labels: string[];
  created: string;
  unit?: string; // filled in by buildDay from the unit label
  property?: string;
}

export async function openGuestIssues(projectKey?: string, asAppMode = false): Promise<OpenIssue[]> {
  const parts = ['labels = host-desk', 'labels = guest-issue', 'statusCategory != Done'];
  if (projectKey) parts.unshift(`project = "${projectKey}"`);
  const jql = `${parts.join(' AND ')} ORDER BY created DESC`;
  const data = await jira(
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=50&fields=summary,status,assignee,labels,created`,
    undefined,
    asAppMode,
  );
  return (data?.issues ?? []).map((i: any) => ({
    key: i.key,
    summary: i.fields?.summary ?? '',
    status: i.fields?.status?.name ?? '',
    assignee: i.fields?.assignee?.displayName,
    assigneeId: i.fields?.assignee?.accountId,
    labels: i.fields?.labels ?? [],
    created: i.fields?.created ?? '',
  }));
}

/** Finds existing sample-labelled Host Desk work items by summary so Load never duplicates or skips due to real issues. */
export async function existingSampleIssues(
  projectKey?: string,
): Promise<{ openSummaries: Set<string>; allSummaries: Set<string> }> {
  const openSummaries = new Set<string>();
  const allSummaries = new Set<string>();
  if (!projectKey) return { openSummaries, allSummaries };
  const jql = `project = "${projectKey}" AND labels = host-desk AND labels = sample`;
  const data = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary,status`);
  for (const i of data?.issues ?? []) {
    // Samples from older versions carry a "[Unit · Property]" prefix.
    const summary = String(i?.fields?.summary ?? '').replace(/^\[[^\]]+\]\s*/, '');
    if (!summary) continue;
    allSummaries.add(summary);
    const cat = String(i?.fields?.status?.statusCategory?.key ?? '').toLowerCase();
    if (cat !== 'done') openSummaries.add(summary);
  }
  return { openSummaries, allSummaries };
}

export async function issueStatuses(keys: string[], asAppMode = false): Promise<Record<string, string>> {
  if (!keys.length) return {};
  const jql = `key in (${keys.join(',')})`;
  const data = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=status`, undefined, asAppMode);
  const out: Record<string, string> = {};
  for (const i of data?.issues ?? []) out[i.key] = i.fields?.status?.name ?? '';
  return out;
}

/**
 * Deletes Host Desk sample, turnover, move and manual-gap work items in the
 * configured Jira project. Never deletes items without the `host-desk` label.
 * If deleting is not allowed, strips Host Desk labels and moves it to Done.
 */
/** Strips Host Desk labels from a work item so Host Desk ignores it. Never throws. */
async function retireIssue(issueKey: string): Promise<boolean> {
  const remove = ['host-desk', 'guest-issue', 'sample', 'turnover', 'move', 'manual-gap', 'repeat-fault', 'escalated'];
  try {
    await jira(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      body: JSON.stringify({
        update: { labels: [...remove.map((l) => ({ remove: l })), { add: 'host-desk-removed' }] },
      }),
    });
    return true;
  } catch (e) {
    console.warn(`retireIssue failed for ${issueKey}: ${String(e).slice(0, 150)}`);
    return false;
  }
}

export async function clearSampleIssues(
  projectKey?: string,
): Promise<{ deleted: number; closed: number; warnings: string[] }> {
  if (!projectKey) return { deleted: 0, closed: 0, warnings: [] };
  const jql = `project = "${projectKey}" AND labels = host-desk AND (labels = sample OR labels = turnover OR labels = move OR labels = manual-gap)`;
  const keys: string[] = [];
  let nextPageToken: string | undefined;

  for (let page = 0; page < 5; page++) {
    const path = nextPageToken
      ? route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary&nextPageToken=${nextPageToken}`
      : route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary`;
    const data = await jira(path);
    for (const issue of data?.issues ?? []) {
      if (issue?.key) keys.push(String(issue.key));
    }
    nextPageToken = data?.nextPageToken ? String(data.nextPageToken) : undefined;
    if (!nextPageToken) break;
  }

  let deleted = 0;
  let closed = 0;
  const warnings: string[] = [];
  await inGroups(keys, 6, async (key) => {
    try {
      await jira(route`/rest/api/3/issue/${key}`, { method: 'DELETE' });
      deleted++;
    } catch (e) {
      // No "Delete issues" permission (common in new business projects): retire the item instead.
      // Removing Host Desk's labels keeps it out of every Host Desk query, so a later
      // Quick start does not count old sample faults twice.
      const unlabelled = await retireIssue(key);
      const done = await transitionToDone(key);
      if (unlabelled || done) closed++;
      else warnings.push(`Could not remove ${key}. Delete or close it in Jira. ${String(e).slice(0, 100)}`);
    }
  });
  return { deleted, closed, warnings };
}

let cachedSite: string | undefined;
/** Base URL of the site, for links in answers. */
/** True when the current user has the Jira global "Administer Jira" permission. Docs: GET /rest/api/3/mypermissions. */
export async function isJiraAdmin(): Promise<boolean> {
  try {
    const data = await jira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
    return Boolean(data?.permissions?.ADMINISTER?.havePermission);
  } catch {
    return false;
  }
}

export async function siteUrl(asAppMode = false): Promise<string> {
  if (cachedSite) return cachedSite;
  try {
    const info = await jira(route`/rest/api/3/serverInfo`, undefined, asAppMode);
    cachedSite = String(info?.baseUrl ?? '').replace(/\/$/, '');
  } catch {
    cachedSite = '';
  }
  return cachedSite;
}

export interface IssueDetails {
  key: string;
  summary: string;
  status: string;
  statusCategory: string;
  labels: string[];
  assignee?: string;
}

export async function getIssue(issueKey: string): Promise<IssueDetails> {
  const data = await jira(route`/rest/api/3/issue/${issueKey}?fields=summary,status,labels,assignee`);
  return {
    key: String(data?.key ?? issueKey),
    summary: String(data?.fields?.summary ?? ''),
    status: String(data?.fields?.status?.name ?? ''),
    statusCategory: String(data?.fields?.status?.statusCategory?.key ?? '').toLowerCase(),
    labels: Array.isArray(data?.fields?.labels) ? data.fields.labels.map(String) : [],
    assignee: data?.fields?.assignee?.displayName,
  };
}

export async function recentUnitIssues(
  projectKey: string | undefined,
  unitId: string,
  excludeKey?: string,
): Promise<OpenIssue[]> {
  const parts = ['labels = host-desk', 'labels = guest-issue', `labels = "unit-${unitId}"`, 'created >= -90d'];
  if (projectKey) parts.unshift(`project = "${projectKey}"`);
  const jql = `${parts.join(' AND ')} ORDER BY created DESC`;
  const data = await jira(
    route`/rest/api/3/search/jql?jql=${jql}&maxResults=6&fields=summary,status,assignee,labels,created`,
  );
  return (data?.issues ?? [])
    .map((i: any) => ({
      key: i.key,
      summary: i.fields?.summary ?? '',
      status: i.fields?.status?.name ?? '',
      assignee: i.fields?.assignee?.displayName,
      labels: i.fields?.labels ?? [],
      created: i.fields?.created ?? '',
    }))
    .filter((i: OpenIssue) => i.key !== excludeKey)
    .slice(0, 5);
}

/** Display name for an account id, for friendlier answers. */
export async function displayName(accountId?: string, asAppMode = false): Promise<string | undefined> {
  if (!accountId) return undefined;
  try {
    const u = await jira(route`/rest/api/3/user?accountId=${accountId}`, undefined, asAppMode);
    return u?.displayName;
  } catch {
    return undefined;
  }
}

export async function currentUser(): Promise<{ accountId: string; displayName?: string }> {
  const u = await jira(route`/rest/api/3/myself`);
  return { accountId: String(u.accountId), displayName: u?.displayName ? String(u.displayName) : undefined };
}

export async function projectDetails(projectKey: string): Promise<{ id: string; key: string; name: string } | undefined> {
  try {
    const p = await jira(route`/rest/api/3/project/${projectKey}`);
    if (!p?.id) return undefined;
    return { id: String(p.id), key: String(p.key ?? projectKey), name: String(p.name ?? projectKey) };
  } catch {
    return undefined;
  }
}

/** Creates a Host Desk business project for Quick start, trying keys HD..HD5. */
export async function createHostDeskProject(leadAccountId: string): Promise<{ key: string; name: string }> {
  const candidates = ['HD', 'HD2', 'HD3', 'HD4', 'HD5'];
  let lastError = 'Could not create Jira project.';
  for (const key of candidates) {
    // UNCONFIRMED: business template key com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking on Jira Cloud.
    const bodies = [
      {
        key,
        name: key === 'HD' ? 'Host Desk' : `Host Desk ${key.slice(2)}`,
        projectTypeKey: 'business',
        projectTemplateKey: 'com.atlassian.jira-core-project-templates:jira-core-simplified-task-tracking',
        leadAccountId,
      },
      {
        key,
        name: key === 'HD' ? 'Host Desk' : `Host Desk ${key.slice(2)}`,
        projectTypeKey: 'business',
        leadAccountId,
      },
    ];
    for (const body of bodies) {
      try {
        const created = await jira(route`/rest/api/3/project`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        return { key: String(created?.key ?? key), name: body.name };
      } catch (e) {
        lastError = String(e);
        if (!lastError.toLowerCase().includes('template')) break;
      }
    }
  }
  throw new HostDeskError(lastError);
}
