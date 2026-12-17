// move-guest: moves a booking checking in on `date` from one unit to a free
// unit, creates a preparation task in Jira, comments on open issues, and logs activity.

import {
  allBookings,
  deleteBooking,
  getSettings,
  listProperties,
  matchUnits,
  nextFrom,
  saveBooking,
  saveTurnover,
} from '../lib/store';
import { addComment, createWorkItem, displayName, openGuestIssues } from '../lib/jira';
import { peopleFor } from '../lib/teams';
import { formatTime12, prettyDate, resolveDate } from '../lib/dates';
import { logActivity, type ActivityActor } from '../lib/activity';
import type { ActionResult } from '../lib/types';

interface Input {
  unit?: string;
  date?: string;
  toUnit?: string;
  reason?: string;
}

export async function moveGuestCore(input: Input, actor: ActivityActor = 'rovo'): Promise<ActionResult> {
  if (!input.unit || !input.toUnit) {
    return { ok: false, message: 'I need both the current unit and the target unit to move the guest.' };
  }

  const settings = await getSettings();
  if (!settings.projectKey) {
    return { ok: false, message: 'No Jira project is set for Host Desk. An admin can pick one in Host Desk > Setup.' };
  }

  const props = await listProperties();
  const fromMatches = matchUnits(props, input.unit);
  if (fromMatches.length === 0) return { ok: false, message: `No unit matched "${input.unit}".` };
  if (fromMatches.length > 1) {
    return {
      ok: false,
      needsClarification: true,
      message: `"${input.unit}" matches ${fromMatches.map((u) => `${u.name} at ${u.property.name}`).join(' and ')}. Ask which one.`,
    };
  }
  const fromUnit = fromMatches[0];

  const toMatches = matchUnits(props, input.toUnit, fromUnit.property.id);
  const toCandidates = toMatches.length ? toMatches : matchUnits(props, input.toUnit);
  if (toCandidates.length === 0) return { ok: false, message: `No target unit matched "${input.toUnit}".` };
  if (toCandidates.length > 1) {
    return {
      ok: false,
      needsClarification: true,
      message: `"${input.toUnit}" matches ${toCandidates.map((u) => `${u.name} at ${u.property.name}`).join(' and ')}. Ask which one.`,
    };
  }
  const toUnit = toCandidates[0];

  if (fromUnit.id === toUnit.id) {
    return { ok: false, message: `The guest is already booked into ${toUnit.name}.` };
  }

  const date = resolveDate(input.date, settings.timezone, 0);
  const bookings = await allBookings();
  const stay = bookings.find((b) => b.unitId === fromUnit.id && b.checkIn === date);
  if (!stay) {
    return { ok: false, message: `No arrival is booked for ${fromUnit.name} on ${prettyDate(date)}.` };
  }

  if (toUnit.sleeps < stay.guests) {
    return {
      ok: false,
      message: `${toUnit.name} at ${toUnit.property.name} only sleeps ${toUnit.sleeps}, but the booking has ${stay.guests} guest(s).`,
    };
  }

  const conflict = bookings.find(
    (b) => b.unitId === toUnit.id && b.checkIn < stay.checkOut && stay.checkIn < b.checkOut,
  );
  if (conflict) {
    return {
      ok: false,
      message: `${toUnit.name} at ${toUnit.property.name} is not free for ${stay.checkIn} to ${stay.checkOut} (occupied by ${conflict.id}).`,
    };
  }

  await deleteBooking(stay);
  await saveBooking({
    ...stay,
    unitId: toUnit.id,
    propertyId: toUnit.property.id,
    movedFrom: fromUnit.id,
  });

  const team = await peopleFor('cleaning', settings);
  const assigneeId = await nextFrom(team.members, 'rr:cleaning');
  const task = await createWorkItem(settings, {
    summary: `Prepare ${toUnit.name} for moved arrival (from ${fromUnit.name})`,
    description: [
      `Rescue move for booking ${stay.id} (${stay.guests} guest(s), checking in ${prettyDate(date)}, out ${prettyDate(stay.checkOut)}).`,
      `Moved from ${fromUnit.name} (${fromUnit.property.name}) to ${toUnit.name} (${toUnit.property.name}).`,
      input.reason ? `Reason: ${input.reason}` : '',
      `Make sure ${toUnit.name} is clean and ready before ${toUnit.property.checkInTime}.`,
      'Created by Host Desk.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    labels: ['host-desk', 'turnover', 'move', `unit-${toUnit.id}`, `prop-${toUnit.property.id}`],
    assigneeId,
    dueDate: date,
    priority: 'Medium',
  });
  await saveTurnover({ unitId: toUnit.id, date, issueKey: task.key, assigneeId });

  try {
    const openIssues = await openGuestIssues(settings.projectKey);
    const unitIssues = openIssues.filter((i) => i.labels.includes(`unit-${fromUnit.id}`));
    for (const issue of unitIssues) {
      await addComment(issue.key, `Guest arriving ${date} moved to ${toUnit.name} by Host Desk.`).catch((e) =>
        console.warn(`Could not comment on ${issue.key}: ${String(e).slice(0, 150)}`),
      );
    }
  } catch (e) {
    console.warn(`move-guest: could not check open issues for ${fromUnit.id}: ${String(e).slice(0, 150)}`);
  }

  const who = await displayName(assigneeId);
  await logActivity({
    actor,
    kind: 'guest-moved',
    text: `Moved ${stay.guest} (${stay.id}) from ${fromUnit.name} to ${toUnit.name} for ${prettyDate(date)}; task ${task.key}${who ? ' (assigned)' : ''}.`,
    issueKey: task.key,
    unitId: toUnit.id,
    url: task.url,
  });

  const guestNote = `Hi ${stay.guest}, we've moved your check-in today to ${toUnit.name} at ${toUnit.property.name} so everything is ready for your ${formatTime12(toUnit.property.checkInTime)} arrival.`;

  return {
    ok: true,
    bookingId: stay.id,
    fromUnit: fromUnit.name,
    toUnit: toUnit.name,
    property: toUnit.property.name,
    date,
    issueKey: task.key,
    url: task.url,
    assignee: who ?? null,
    guestNote,
    message:
      `Moved ${stay.guest} (${stay.id}) from ${fromUnit.name} to ${toUnit.name} at ${toUnit.property.name} for ${prettyDate(date)}. ` +
      `Created Jira prep task ${task.key}` +
      (who ? `, assigned to ${who}. ` : ' (unassigned). ') +
      `Note for guest: "${guestNote}"`,
  };
}

export async function moveGuest(payload: Input & Record<string, unknown>) {
  console.time('action:move-guest');
  try {
    return await moveGuestCore(payload);
  } catch (e) {
    console.error('move-guest failed', e);
    return {
      ok: false,
      message: `Host Desk could not move the guest: ${String(e).slice(0, 200)}. Check the Jira project in Host Desk > Setup.`,
    };
  } finally {
    console.timeEnd('action:move-guest');
  }
}
