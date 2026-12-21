// Jira trigger: updates unit readiness when cleaning tasks change status and
// logs when guest issues are resolved. Uses api.asApp() because triggers have no user.
//
// Docs:
//   https://developer.atlassian.com/platform/forge/manifest-reference/modules/trigger/
//   https://developer.atlassian.com/platform/forge/events-reference/jira/

import api, { route } from '@forge/api';
import { listActivity, logActivity } from '../lib/activity';
import { listProperties, markReady, readyOn, turnoverByIssueKey, unmarkReady } from '../lib/store';

async function fetchIssueAsApp(issueKey: string): Promise<{ statusCategory?: string; labels: string[] }> {
  const res = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=status,labels`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Jira ${res.status} reading ${issueKey}`);
  }
  const data: any = await res.json();
  return {
    statusCategory: data?.fields?.status?.statusCategory?.key,
    labels: Array.isArray(data?.fields?.labels) ? data.fields.labels.map(String) : [],
  };
}

async function unitNameFor(unitId: string): Promise<string> {
  const props = await listProperties();
  for (const p of props) {
    const found = p.units.find((u) => u.id === unitId);
    if (found) return found.name;
  }
  return unitId;
}

export async function onIssueUpdated(event: any): Promise<void> {
  try {
    const items: any[] = event?.changelog?.items ?? [];
    const statusChange = items.find((item) => item?.field === 'status');
    if (!statusChange) return;

    const issueKey = String(event?.issue?.key ?? '').trim();
    if (!issueKey) return;

    // UNCONFIRMED: live avi:jira:updated:issue payload may omit statusCategory or labels, so re-fetch via asApp() when missing.
    let statusCategory: string | undefined = event?.issue?.fields?.status?.statusCategory?.key;
    let labels: string[] | undefined = Array.isArray(event?.issue?.fields?.labels)
      ? event.issue.fields.labels.map(String)
      : undefined;

    if (!statusCategory || !labels) {
      const fresh = await fetchIssueAsApp(issueKey);
      statusCategory = statusCategory ?? fresh.statusCategory;
      labels = labels ?? fresh.labels;
    }

    const isDone = String(statusCategory ?? '').toLowerCase() === 'done';

    if (labels.includes('turnover')) {
      const rec = await turnoverByIssueKey(issueKey);
      if (!rec) return;
      if (isDone) {
        const currentReady = await readyOn(rec.date);
        const alreadySame = currentReady[rec.unitId]?.issueKey === issueKey;
        await markReady(rec.date, rec.unitId, {
          by: event?.atlassianId ? String(event.atlassianId) : undefined,
          issueKey,
        });
        if (!alreadySame) {
          const unitName = await unitNameFor(rec.unitId);
          await logActivity({
            actor: 'trigger',
            kind: 'unit-ready',
            text: `${unitName} is ready, cleaning ${issueKey} done.`,
            issueKey,
            unitId: rec.unitId,
          });
        }
      } else {
        await unmarkReady(rec.date, rec.unitId);
      }
      return;
    }

    if (labels.includes('guest-issue') && isDone) {
      const unitLabel = labels.find((l) => l.startsWith('unit-'));
      const unitId = unitLabel ? unitLabel.slice('unit-'.length) : undefined;
      const unitName = unitId ? await unitNameFor(unitId) : 'unit';
      const recent = await listActivity(40);
      if (recent.some((a) => a.kind === 'issue-fixed' && a.issueKey === issueKey)) return;
      await logActivity({
        actor: 'trigger',
        kind: 'issue-fixed',
        text: `${issueKey} fixed in ${unitName}.`,
        issueKey,
        unitId,
      });
    }
  } catch (e) {
    console.warn('onIssueUpdated failed', e);
  }
}
