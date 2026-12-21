// plan-turnovers: one cleaning task per unit that checks out on a date,
// spread across the cleaning team. Safe to run twice: units that already have
// a cleaning task for that date are skipped.

import {
  getSettings, listProperties, matchProperty, checkoutsOn, allBookings, getTurnover, saveTurnover, nextFrom,
} from '../lib/store';
import { createWorkItem, displayName } from '../lib/jira';
import { peopleFor } from '../lib/teams';
import { resolveDate, prettyDate } from '../lib/dates';
import { logActivity, type ActivityActor } from '../lib/activity';
import type { ActionResult } from '../lib/types';

interface Input {
  date?: string;
  property?: string;
}

export async function planTurnoversCore(
  input: Input,
  actor: ActivityActor = 'rovo',
  opts: { asApp?: boolean } = {},
): Promise<ActionResult> {
  const settings = await getSettings();
  if (!settings.projectKey) {
    return { ok: false, message: 'No Jira project is set for Host Desk. An admin can pick one in Host Desk > Setup.' };
  }
  const date = resolveDate(input.date, settings.timezone, 1); // default tomorrow
  const props = await listProperties();
  const only = input.property ? matchProperty(props, input.property) : undefined;
  if (input.property && !only) return { ok: false, message: `No property matched "${input.property}".` };

  const unitInfo = new Map(props.flatMap((p) => p.units.map((u) => [u.id, { unit: u, property: p }] as const)));
  const checkouts = (await checkoutsOn(date)).filter((b) => unitInfo.has(b.unitId) && (!only || b.propertyId === only.id));
  if (!checkouts.length) {
    return { ok: true, created: [], skipped: [], message: `No check-outs on ${prettyDate(date)}${only ? ` at ${only.name}` : ''}, so no cleanings are needed.` };
  }

  const arrivals = new Set((await allBookings()).filter((b) => b.checkIn === date).map((b) => b.unitId));
  const team = await peopleFor('cleaning', settings, { useCacheOnly: opts.asApp });
  const created: { unit: string; property: string; issueKey: string; assignee?: string; sameDay: boolean }[] = [];
  const skipped: { unit: string; issueKey: string }[] = [];
  const nameCache = new Map<string, string | undefined>();
  const lookupName = async (accountId?: string) => {
    if (!accountId) return undefined;
    if (nameCache.has(accountId)) return nameCache.get(accountId);
    if (nameCache.size >= 10) return undefined;
    const name = await displayName(accountId, Boolean(opts.asApp));
    nameCache.set(accountId, name);
    return name;
  };

  for (const b of checkouts.sort((a, c) => a.unitId.localeCompare(c.unitId))) {
    const { unit, property } = unitInfo.get(b.unitId)!;
    const existing = await getTurnover(date, unit.id);
    if (existing) {
      skipped.push({ unit: unit.name, issueKey: existing.issueKey });
      continue;
    }
    const sameDay = arrivals.has(unit.id);
    const assigneeId = await nextFrom(team.members, 'rr:cleaning');
    const [item, assignee] = await Promise.all([
      createWorkItem(
        settings,
        {
          summary: `Clean ${unit.name} (${property.name}) after check-out${sameDay ? `, ready by ${property.checkInTime}` : ''}`,
          description: [
            `Turnover clean for ${unit.name} at ${property.name}, ${property.area}, ${property.city}.`,
            `Guest checks out by ${property.checkOutTime} on ${prettyDate(date)} (booking ${b.id}).`,
            sameDay
              ? `Same-day turnover: the next guest arrives at ${property.checkInTime}. Finish before then.`
              : 'No arrival the same day.',
            'Checklist: linen and towels, bathroom, kitchen, restock tea and water, check the geyser and AC remote work, report any damage as a guest issue.',
            'Created by Host Desk.',
          ].join('\n\n'),
          labels: ['host-desk', 'turnover', `unit-${unit.id}`, `prop-${property.id}`, ...(sameDay ? ['same-day'] : [])],
          assigneeId,
          dueDate: date,
          priority: 'Medium',
        },
        Boolean(opts.asApp),
      ),
      lookupName(assigneeId),
    ]);
    await saveTurnover({ unitId: unit.id, date, issueKey: item.key, assigneeId });
    created.push({
      unit: unit.name,
      property: property.name,
      issueKey: item.key,
      assignee,
      sameDay,
    });
  }

  if (created.length) {
    await logActivity({
      actor,
      kind: 'cleanings-planned',
      text: `Planned ${created.length} cleaning task(s) for ${prettyDate(date)}: ${created.map((c) => `${c.unit} (${c.issueKey})`).join(', ')}.`,
    });
  }

  return {
    ok: true,
    date,
    created,
    skipped,
    assigneeSource: team.source,
    teamNote: team.error,
    message:
      `${created.length} cleaning task(s) created for ${prettyDate(date)}` +
      (created.length ? `: ${created.map((c) => `${c.unit} ${c.issueKey}${c.assignee ? ` (${c.assignee})` : ''}${c.sameDay ? ' same-day' : ''}`).join('; ')}.` : '.') +
      (skipped.length ? ` ${skipped.length} already planned.` : '') +
      (team.members.length ? '' : ' Nobody is set for cleaning yet, so the tasks are unassigned.'),
  };
}

export async function planTurnovers(payload: Input & Record<string, unknown>) {
  console.time('action:plan-turnovers');
  try {
    return await planTurnoversCore(payload);
  } catch (e) {
    console.error('plan-turnovers failed', e);
    return {
      ok: false,
      message: `Host Desk could not plan cleanings: ${String(e).slice(0, 200)}. Check the Jira project in Host Desk > Setup.`,
    };
  } finally {
    console.timeEnd('action:plan-turnovers');
  }
}
