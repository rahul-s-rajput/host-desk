// add-to-manual: appends a confirmed Q&A to the Confluence house manual and its
// KVS fallback copy, marks the manual gap answered, and logs activity.

import { appendToManual } from '../lib/confluence';
import { todayIn } from '../lib/dates';
import { currentUser } from '../lib/jira';
import {
  gapIdFor,
  getManualText,
  getSettings,
  listProperties,
  matchProperty,
  matchUnits,
  saveManualText,
  updateGap,
} from '../lib/store';
import { logActivity, type ActivityActor } from '../lib/activity';
import type { ActionResult, Property } from '../lib/types';

interface Input {
  property?: string;
  unit?: string;
  question?: string;
  answer?: string;
  gapId?: string;
}

export async function addToManualCore(input: Input, actor: ActivityActor = 'rovo'): Promise<ActionResult> {
  const question = String(input.question ?? '').trim();
  const answer = String(input.answer ?? '').trim();
  if (!question || !answer) {
    return { ok: false, message: 'I need both the question and the answer to add to the house manual.' };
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
      message: `Which property manual should I update? Properties: ${props.map((p) => p.name).join(', ')}.`,
    };
  }

  const settings = await getSettings();
  const dateStr = todayIn(settings.timezone);
  const me = await currentUser().catch(() => undefined);
  const addedBy = me?.displayName ?? 'Host';

  let url = property.manualPageUrl;
  let confluenceWarning: string | undefined;
  if (property.manualPageId) {
    try {
      const updated = await appendToManual(property.manualPageId, question, answer, addedBy, dateStr);
      url = updated.url || url;
    } catch (e) {
      confluenceWarning = String(e).slice(0, 150);
      console.warn(`addToManual Confluence update failed: ${confluenceWarning}`);
    }
  }

  // Keep the KVS fallback copy in sync so find-answer finds this answer immediately.
  const currentMd = (await getManualText(property.id)) ?? `# House manual: ${property.name}\n`;
  const block = `\n## ${question}\n${answer}\n(Added by Host Desk on ${dateStr}, confirmed by ${addedBy}.)\n`;
  await saveManualText(property.id, `${currentMd.trimEnd()}\n${block}`);

  const gapKey = input.gapId || gapIdFor(question, property.id);
  await updateGap(gapKey, { status: 'answered', propertyId: property.id });
  // Also mark matching property-less gap answered if one exists.
  if (!input.gapId) await updateGap(gapIdFor(question, undefined), { status: 'answered' });

  await logActivity({
    actor,
    kind: 'manual-updated',
    text: `Added answer to ${property.name} house manual: "${question}".`,
    url,
  });

  return {
    ok: true,
    property: property.name,
    url: url ?? null,
    confluenceWarning,
    message:
      `Added "${question}" to the ${property.name} house manual.` +
      (confluenceWarning ? ` Note: Confluence update failed (${confluenceWarning}), saved in Host Desk storage.` : ''),
  };
}

export async function addToManual(payload: Input & Record<string, unknown>) {
  console.time('action:add-to-manual');
  try {
    return await addToManualCore(payload);
  } catch (e) {
    console.error('add-to-manual failed', e);
    return { ok: false, message: `Host Desk could not update the house manual: ${String(e).slice(0, 200)}. Check Confluence space permissions in Host Desk > Setup.` };
  } finally {
    console.timeEnd('action:add-to-manual');
  }
}
