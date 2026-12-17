// Jira trigger on-issue-created: auto-triages work items created directly in Jira.
// Uses api.asApp() because triggers have no active user; Confluence falls back
// to the KVS manual copy if asUser() fails.
//
// Docs:
//   https://developer.atlassian.com/platform/forge/manifest-reference/modules/trigger/
//   https://developer.atlassian.com/platform/forge/events-reference/jira/

import api, { route } from '@forge/api';
import { findAnswerCore } from '../actions/findAnswer';
import { logActivity } from '../lib/activity';
import {
  countUnitCategoryFaults,
  faultCategory,
  repeatFaultSentence,
  stripUnitPrefix,
} from '../lib/insights';
import { adf, linkDuplicateIssue, openGuestIssues, priorityIdFor, priorityNameForUrgency } from '../lib/jira';
import { getSettings, hasTriggerRun, listProperties, markTriggerRun, matchUnits, nextFrom } from '../lib/store';
import { peopleFor } from '../lib/teams';

function adfToText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (typeof node.text === 'string') return node.text;
  if (Array.isArray(node.content)) return node.content.map(adfToText).filter(Boolean).join(' ');
  return '';
}

function guessUrgency(text: string): 'urgent' | 'low' | 'normal' {
  if (/locked\s*out|no\s+water|no\s+power|smoke|gas\s+smell|leak|sparking/i.test(text)) return 'urgent';
  if (/dripping|small|when\s+you\s+can/i.test(text)) return 'low';
  return 'normal';
}

export async function onIssueCreated(event: any): Promise<void> {
  try {
    // UNCONFIRMED: live avi:jira:created:issue event sets selfGenerated=true for app-created issues when filter.ignoreSelf isn't enough.
    if (event?.selfGenerated) return;

    const issueKey = String(event?.issue?.key ?? '').trim();
    if (!issueKey) return;
    if (await hasTriggerRun(issueKey)) return;

    const settings = await getSettings();
    if (!settings.projectKey) return;

    const res = await api
      .asApp()
      .requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,labels,assignee,project`, {
        headers: { Accept: 'application/json' },
      });
    if (!res.ok) {
      console.warn(`onIssueCreated: app cannot read ${issueKey} (Jira ${res.status}); skipping triage.`);
      return;
    }

    const issue: any = await res.json();
    const projectKey = String(issue?.fields?.project?.key ?? '');
    if (projectKey !== settings.projectKey) return;

    const existingLabels: string[] = Array.isArray(issue?.fields?.labels) ? issue.fields.labels.map(String) : [];
    if (existingLabels.includes('host-desk')) return;

    const summary = String(issue?.fields?.summary ?? '');
    const descText = adfToText(issue?.fields?.description);
    const props = await listProperties();
    if (!props.length) return;

    let matches = matchUnits(props, summary);
    if (!matches.length && descText) matches = matchUnits(props, descText);
    if (matches.length !== 1) return;

    await markTriggerRun(issueKey);

    const unit = matches[0];
    const combined = `${summary}\n${descText}`.trim();
    const urgency = guessUrgency(combined);
    const category = faultCategory(combined);

    let duplicateOf: string | undefined;
    if (category !== 'other') {
      try {
        const open = await openGuestIssues(settings.projectKey, true);
        const dup = open.find(
          (i) =>
            i.key !== issueKey &&
            !i.labels.includes('duplicate') &&
            i.labels.includes(`unit-${unit.id}`) &&
            faultCategory(stripUnitPrefix(i.summary)) === category,
        );
        if (dup) {
          duplicateOf = dup.key;
          await linkDuplicateIssue(issueKey, dup.key, true);
        }
      } catch (e) {
        console.warn(`onIssueCreated: duplicate check failed for ${issueKey}: ${String(e).slice(0, 150)}`);
      }
    }

    let repeatNote: string | undefined;
    if (!duplicateOf) {
      let priorCount = 0;
      try {
        const prior = await countUnitCategoryFaults(unit.id, category, 30, {
          asApp: true,
          projectKey: settings.projectKey,
          excludeKey: issueKey,
        });
        priorCount = prior.count;
      } catch (e) {
        console.warn(`onIssueCreated: repeat fault check failed for ${issueKey}: ${String(e).slice(0, 150)}`);
      }
      if (priorCount >= 1) repeatNote = repeatFaultSentence(priorCount + 1, category, unit.name);
    }

    const labels = Array.from(
      new Set([
        ...existingLabels,
        'host-desk',
        'guest-issue',
        `unit-${unit.id}`,
        `prop-${unit.property.id}`,
        `urgency-${urgency}`,
        ...(duplicateOf ? ['duplicate'] : []),
        ...(repeatNote ? ['repeat-fault'] : []),
      ]),
    );

    const priorityId = await priorityIdFor(priorityNameForUrgency(urgency), true);
    const updateFields: Record<string, unknown> = { labels };
    if (priorityId) updateFields.priority = { id: priorityId };

    let updateRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: updateFields }),
    });
    if (!updateRes.ok && priorityId) {
      updateRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { labels } }),
      });
    }
    if (!updateRes.ok) {
      console.warn(`onIssueCreated: label update failed for ${issueKey}: ${updateRes.status}`);
    }

    let assigneeId: string | undefined;
    if (!issue?.fields?.assignee?.accountId) {
      // Triggers run asApp with no user, so read cached Teamwork Graph members first, then Setup picks.
      const team = await peopleFor('repairs', settings, { useCacheOnly: true });
      assigneeId = await nextFrom(team.members, 'rr:repairs');
      if (assigneeId) {
        const assignRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/assignee`, {
          method: 'PUT',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ accountId: assigneeId }),
        });
        if (!assignRes.ok) {
          console.warn(`onIssueCreated: assign failed for ${issueKey}: ${assignRes.status}`);
        }
      }
    }

    const ans = await findAnswerCore({
      question: combined,
      unit: unit.name,
      property: unit.property.name,
    });
    const passages: any[] = Array.isArray(ans.passages) ? ans.passages : [];

    const dupNote = duplicateOf ? `Looks like a duplicate of ${duplicateOf}.` : '';
    let commentText: string;
    if (ans.ok && passages.length) {
      const top = passages[0];
      commentText = [
        dupNote,
        `Host Desk found this in the ${unit.property.name} house manual:`,
        `${top.heading}: ${top.text}`,
        top.url ? `Read more: [${unit.property.name} house manual](${top.url})` : '',
        repeatNote ?? '',
        "If this doesn't fix it, reply here and the repairs team will take it.",
      ]
        .filter(Boolean)
        .join('\n\n');
    } else {
      commentText = [
        dupNote,
        `Host Desk checked the ${unit.property.name} house manual, but it doesn't cover this yet. The gap has been recorded.`,
        repeatNote ?? '',
      ]
        .filter(Boolean)
        .join('\n\n');
    }

    const commentRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: adf(commentText) }),
    });
    if (!commentRes.ok) {
      console.warn(`onIssueCreated: comment failed for ${issueKey}: ${commentRes.status}`);
    }

    await logActivity({
      actor: 'trigger',
      kind: duplicateOf ? 'issue-duplicate' : 'issue-triaged',
      text:
        `Auto-triaged ${issueKey} for ${unit.name} at ${unit.property.name} (${urgency})` +
        (assigneeId ? ', assigned to repairs' : '') +
        (duplicateOf ? `; possible duplicate of ${duplicateOf}` : '') +
        '.',
      issueKey,
      unitId: unit.id,
    });
  } catch (e) {
    console.warn('onIssueCreated failed', e);
  }
}
