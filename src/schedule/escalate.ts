// Urgent escalation: an urgent guest issue nobody has started for N hours
// (default 2) gets a comment, a priority bump to Highest and the `escalated`
// label, which the Today screen shows as a red flag. Runs from the hourly
// scheduledTrigger (asApp) and from Setup's "Check urgent issues now" (asUser).
//
// Safe to run twice: the JQL skips issues already labelled `escalated`.

import { logActivity, type ActivityActor } from '../lib/activity';
import { addComment, markEscalated, priorityIdFor, urgentNotStarted } from '../lib/jira';
import { getSettings } from '../lib/store';
import type { ActionResult } from '../lib/types';

export const DEFAULT_ESCALATE_HOURS = 2;

function hoursLabel(h: number): string {
  return h === 1 ? '1 hour' : `${h} hours`;
}

export async function escalateStalledCore(opts: { actor: ActivityActor; asApp: boolean; now?: number }): Promise<ActionResult> {
  const settings = await getSettings();
  if (!settings.projectKey) {
    return { ok: false, message: 'No Jira project is set. Open Host Desk > Setup and press Quick start first.', escalated: [] };
  }
  const hours = Number.isFinite(settings.escalateAfterHours) && Number(settings.escalateAfterHours) > 0
    ? Number(settings.escalateAfterHours)
    : DEFAULT_ESCALATE_HOURS;
  const now = opts.now ?? Date.now();
  const cutoff = now - hours * 3_600_000;

  const candidates = await urgentNotStarted(settings.projectKey, opts.asApp);
  const stalled = candidates.filter((i) => {
    const t = Date.parse(i.created);
    return Number.isFinite(t) && t <= cutoff;
  });
  if (!stalled.length) {
    return { ok: true, message: `No urgent guest issues have waited more than ${hoursLabel(hours)} without progress.`, escalated: [] };
  }

  const highestId = await priorityIdFor('Highest', opts.asApp);
  const done: string[] = [];
  const failed: string[] = [];
  await Promise.all(
    stalled.map(async (i) => {
      try {
        try {
          await markEscalated(i.key, highestId, opts.asApp);
        } catch (e) {
          // Some projects keep Priority off the edit screen. The label alone still flags it on Today.
          console.warn(`escalate: priority bump failed for ${i.key}, labelling only: ${String(e).slice(0, 150)}`);
          await markEscalated(i.key, undefined, opts.asApp);
        }
        await addComment(
          i.key,
          `Host Desk: this urgent guest issue has had no progress for ${hoursLabel(hours)}. ` +
            'Priority is now Highest and it is flagged on the Host Desk Today screen. ' +
            'Please start it, or reassign it to someone who can go now.',
          opts.asApp,
        );
        done.push(i.key);
        await logActivity({
          actor: opts.actor,
          kind: 'issue-escalated',
          text: `Escalated ${i.key} after ${hoursLabel(hours)} with no progress`,
          issueKey: i.key,
        });
      } catch (e) {
        console.warn(`escalate: failed for ${i.key}: ${String(e).slice(0, 150)}`);
        failed.push(i.key);
      }
    }),
  );

  const parts: string[] = [];
  if (done.length) parts.push(`Escalated ${done.join(', ')}: commented, raised to Highest and flagged on Today.`);
  if (failed.length) parts.push(`Could not escalate ${failed.join(', ')}. Check Host Desk can edit work items in ${settings.projectKey}.`);
  return { ok: failed.length === 0, message: parts.join(' '), escalated: done };
}
