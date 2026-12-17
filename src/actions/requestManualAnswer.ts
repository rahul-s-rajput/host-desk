// request-manual-answer: creates a Jira work item asking the house manual page
// owner to add an answer for an unanswered question.

import { createWorkItem, displayName } from '../lib/jira';
import { gapIdFor, getSettings, listProperties, matchProperty, matchUnits, updateGap } from '../lib/store';
import { pageOwner } from '../lib/teams';
import { logActivity, type ActivityActor } from '../lib/activity';
import type { ActionResult, Property } from '../lib/types';

interface Input {
  property?: string;
  unit?: string;
  question?: string;
  gapId?: string;
}

export async function requestManualAnswerCore(
  input: Input,
  actor: ActivityActor = 'rovo',
  cloudId?: string,
): Promise<ActionResult> {
  const question = String(input.question ?? '').trim();
  if (!question) return { ok: false, message: 'I need the question to ask the manual owner.' };

  const settings = await getSettings();
  if (!settings.projectKey) {
    return { ok: false, message: 'No Jira project is set for Host Desk. An admin can pick one in Host Desk > Setup.' };
  }

  const props = await listProperties();
  if (!props.length) {
    return { ok: false, message: 'Host Desk has no properties yet. Load sample rentals in Setup first.' };
  }

  let property: Property | undefined = matchProperty(props, input.property);
  if (!property && input.unit) {
    const units = matchUnits(props, input.unit);
    if (units.length > 1) {
      return {
        ok: false,
        needsClarification: true,
        message: `"${input.unit}" matches ${units.map((u) => `${u.name} at ${u.property.name}`).join(' and ')}. Ask which property.`,
      };
    }
    property = units[0]?.property;
  }
  if (!property) {
    return {
      ok: false,
      needsClarification: true,
      message: `Which property manual does this belong to? Properties: ${props.map((p) => p.name).join(', ')}.`,
    };
  }

  const owner = await pageOwner(property.manualPageId, cloudId);
  const assigneeId = owner.accountId;
  const ownerName = await displayName(assigneeId);

  const created = await createWorkItem(settings, {
    summary: `Add to the ${property.name} house manual: ${question}`,
    description: [
      `A guest or host asked: "${question}"`,
      `The ${property.name} house manual did not cover this.`,
      property.manualPageUrl ? `House manual page: [House manual: ${property.name}](${property.manualPageUrl})` : '',
      'Please add the answer to the Confluence page or reply in Host Desk > Manual.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    labels: ['host-desk', 'manual-gap', `prop-${property.id}`],
    assigneeId,
    priority: 'Medium',
  });

  const gapKey = input.gapId || gapIdFor(question, property.id);
  await updateGap(gapKey, { status: 'asked', taskKey: created.key, propertyId: property.id });
  if (!input.gapId) await updateGap(gapIdFor(question, undefined), { status: 'asked', taskKey: created.key });

  await logActivity({
    actor,
    kind: 'manual-gap-asked',
    text:
      `Created ${created.key} to update ${property.name} manual` +
      (ownerName ? ', assigned to the page owner.' : '.'), // no names in the stored log (privacy)
    issueKey: created.key,
    url: created.url,
  });

  const ownerNote = ownerName
    ? owner.source === 'teamwork-graph'
      ? `assigned to ${ownerName} (found through the Teamwork Graph)`
      : `assigned to ${ownerName}`
    : 'left unassigned (no page owner found)';

  return {
    ok: true,
    issueKey: created.key,
    url: created.url,
    owner: ownerName ?? null,
    ownerSource: owner.source,
    message: `Created ${created.key} for the ${property.name} house manual, ${ownerNote}.`,
  };
}

export async function requestManualAnswer(payload: Input & Record<string, unknown>) {
  console.time('action:request-manual-answer');
  try {
    const cloudId = String((payload as any)?.context?.cloudId ?? '').trim() || undefined;
    return await requestManualAnswerCore(payload, 'rovo', cloudId);
  } catch (e) {
    console.error('request-manual-answer failed', e);
    return { ok: false, message: `Host Desk could not create the manual task: ${String(e).slice(0, 200)}. Check Jira project settings in Host Desk > Setup.` };
  } finally {
    console.timeEnd('action:request-manual-answer');
  }
}
