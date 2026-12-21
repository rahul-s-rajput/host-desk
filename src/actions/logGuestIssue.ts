// log-guest-issue: create a Jira work item for a guest problem and assign it
// to the next person on the repairs team.

import { getSettings, listProperties, matchUnits, nextFrom, allBookings } from '../lib/store';
import {
  addComment,
  createWorkItem,
  displayName,
  openGuestIssues,
  priorityNameForUrgency,
  siteUrl,
} from '../lib/jira';
import { peopleFor } from '../lib/teams';
import { todayIn } from '../lib/dates';
import { logActivity, type ActivityActor } from '../lib/activity';
import {
  categoryLabel,
  countUnitCategoryFaults,
  faultCategory,
  repeatFaultSentence,
  stripUnitPrefix,
} from '../lib/insights';
import type { ActionResult } from '../lib/types';

interface Input {
  unit?: string;
  problem?: string;
  urgency?: string;
  details?: string;
}

function normUrgency(u?: string): 'low' | 'normal' | 'urgent' {
  const t = (u ?? '').toLowerCase();
  if (/urgent|high|critical|asap|emergency/.test(t)) return 'urgent';
  if (/low|minor|later/.test(t)) return 'low';
  return 'normal';
}

export async function logGuestIssueCore(input: Input, actor: ActivityActor = 'rovo'): Promise<ActionResult> {
  const problem = String(input.problem ?? '').trim();
  if (!input.unit || !problem) return { ok: false, message: 'I need the unit and a short description of the problem.' };

  const settings = await getSettings();
  if (!settings.projectKey) {
    return { ok: false, message: 'No Jira project is set for Host Desk. An admin can pick one in Host Desk > Setup.' };
  }
  const props = await listProperties();
  const units = matchUnits(props, input.unit);
  if (units.length === 0) {
    return { ok: false, message: `No unit called "${input.unit}". Known units: ${props.flatMap((p) => p.units.map((u) => u.name)).join(', ')}.` };
  }
  if (units.length > 1) {
    return {
      ok: false,
      needsClarification: true,
      message: `"${input.unit}" matches ${units.map((u) => `${u.name} at ${u.property.name}`).join(' and ')}. Ask which one.`,
    };
  }
  const unit = units[0];
  const urgency = normUrgency(input.urgency);
  const today = todayIn(settings.timezone);
  const category = faultCategory(`${problem} ${input.details ?? ''}`);

  // Duplicate check: reuse an open guest-issue in the same unit with the same fault category.
  if (category !== 'other') {
    try {
      const open = await openGuestIssues(settings.projectKey);
      const dup = open.find(
        (i) =>
          !i.labels.includes('duplicate') &&
          i.labels.includes(`unit-${unit.id}`) &&
          faultCategory(stripUnitPrefix(i.summary)) === category,
      );
      if (dup) {
        const commentLines = [
          `Another guest report for ${unit.name} (${urgency}): ${problem}`,
          input.details ? `Details: ${input.details}` : '',
        ].filter(Boolean);
        await addComment(dup.key, commentLines.join('\n\n'));
        const url = `${await siteUrl()}/browse/${dup.key}`;
        await logActivity({
          actor,
          kind: 'issue-duplicate',
          text: `Added report to existing open ${categoryLabel(category)} issue ${dup.key} for ${unit.name}.`,
          issueKey: dup.key,
          unitId: unit.id,
          url,
        });
        return {
          ok: true,
          duplicate: true,
          duplicateOf: dup.key,
          issueKey: dup.key,
          url,
          unit: unit.name,
          property: unit.property.name,
          urgency,
          assignee: dup.assignee ?? null,
          message:
            `An open ${categoryLabel(category)} issue already exists for ${unit.name}: ${dup.key}. ` +
            'Added the new details as a comment instead of creating a duplicate work item.',
        };
      }
    } catch (e) {
      console.warn(`log-guest-issue: duplicate check failed: ${String(e).slice(0, 150)}`);
    }
  }

  const stay = (await allBookings()).find((b) => b.unitId === unit.id && b.checkIn <= today && b.checkOut > today);
  const team = await peopleFor('repairs', settings);
  const assigneeId = await nextFrom(team.members, 'rr:repairs');

  let priorCount = 0;
  try {
    const prior = await countUnitCategoryFaults(unit.id, category, 30, { projectKey: settings.projectKey });
    priorCount = prior.count;
  } catch (e) {
    console.warn(`log-guest-issue: repeat fault check failed: ${String(e).slice(0, 150)}`);
  }
  const repeatNote = priorCount >= 1 ? repeatFaultSentence(priorCount + 1, category, unit.name) : undefined;

  const description = [
    `Guest issue at ${unit.name}, ${unit.property.name} (${unit.property.area}, ${unit.property.city}).`,
    `Problem: ${problem}`,
    `Urgency: ${urgency}`,
    input.details ? `Details: ${input.details}` : '',
    stay ? `Current stay: booking ${stay.id}, checking out ${stay.checkOut}.` : 'No guest is checked in to this unit today.',
    repeatNote ?? '',
    'Logged by Host Desk.',
  ]
    .filter(Boolean)
    .join('\n\n');

  const created = await createWorkItem(settings, {
    // Plain title. The unit and property are in the labels, the description and the issue panel.
    summary: problem.charAt(0).toUpperCase() + problem.slice(1),
    description,
    labels: [
      'host-desk',
      'guest-issue',
      `unit-${unit.id}`,
      `prop-${unit.property.id}`,
      `urgency-${urgency}`,
      ...(repeatNote ? ['repeat-fault'] : []),
    ],
    assigneeId,
    dueDate: urgency === 'urgent' ? today : undefined,
    priority: priorityNameForUrgency(urgency),
  });

  const who = await displayName(assigneeId);
  await logActivity({
    actor,
    kind: 'issue-logged',
    text:
      `Logged ${created.key} for ${unit.name} at ${unit.property.name} (${urgency})` +
      (who ? ', assigned.' : ', unassigned.'), // no names in the stored log (privacy)
    issueKey: created.key,
    unitId: unit.id,
    url: created.url,
  });

  return {
    ok: true,
    issueKey: created.key,
    url: created.url,
    unit: unit.name,
    property: unit.property.name,
    urgency,
    repeatCount: priorCount + 1,
    repeatNote,
    assignee: who ?? null,
    assigneeSource: team.source,
    teamNote: team.error,
    message:
      `Logged Jira work item ${created.key} for ${unit.name} at ${unit.property.name} (${urgency})` +
      (who ? ` and assigned it to ${who}.` : '. Nobody is set for repairs yet, so it is unassigned.') +
      (repeatNote ? ` ${repeatNote}` : ''),
  };
}

export async function logGuestIssue(payload: Input & Record<string, unknown>) {
  console.time('action:log-guest-issue');
  try {
    return await logGuestIssueCore(payload);
  } catch (e) {
    console.error('log-guest-issue failed', e);
    return {
      ok: false,
      message: `Host Desk could not create the work item: ${String(e).slice(0, 200)}. Check the Jira project in Host Desk > Setup.`,
    };
  } finally {
    console.timeEnd('action:log-guest-issue');
  }
}
