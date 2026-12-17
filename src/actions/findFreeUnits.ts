// find-free-units: finds available units for a date range, excluding units
// with open urgent guest issues, ranked nearest to a reference unit.

import { allBookings, getSettings, listProperties, matchProperty, matchUnits, readyOn } from '../lib/store';
import { openGuestIssues, type OpenIssue } from '../lib/jira';
import { addDays, prettyDate, resolveDate } from '../lib/dates';
import type { ActionResult, Booking, Property, ReadyRecord } from '../lib/types';

interface Input {
  from?: string;
  nights?: number;
  guests?: number;
  property?: string;
  nearUnit?: string;
}

export interface FreeUnitOption {
  unitId: string;
  unit: string;
  propertyId: string;
  property: string;
  kind: string;
  sleeps: number;
  needsClean: boolean;
}

export interface FreeUnitPreloaded {
  props?: Property[];
  bookings?: Booking[];
  ready?: Record<string, ReadyRecord>;
  openIssues?: OpenIssue[];
}

export async function findFreeUnitsCore(
  input: Input,
  preloaded: FreeUnitPreloaded = {},
): Promise<ActionResult & { units?: FreeUnitOption[] }> {
  const settings = await getSettings();
  const from = resolveDate(input.from, settings.timezone, 0);
  const nightsCount = Math.max(1, Math.floor(Number(input.nights) || 1));
  const guestsCount = Math.max(1, Math.floor(Number(input.guests) || 1));
  const to = addDays(from, nightsCount);

  const props = preloaded.props ?? (await listProperties());
  if (!props.length) {
    return { ok: false, message: 'Host Desk has no properties yet. Open Host Desk > Setup and press "Load sample rentals".' };
  }

  const filterProp = input.property ? matchProperty(props, input.property) : undefined;
  if (input.property && !filterProp) {
    return { ok: false, message: `No property matched "${input.property}".` };
  }

  const nearMatches = input.nearUnit ? matchUnits(props, input.nearUnit) : [];
  const near = nearMatches.length === 1 ? nearMatches[0] : nearMatches[0];

  const [bookings, ready, openIssues] = await Promise.all([
    preloaded.bookings ? Promise.resolve(preloaded.bookings) : allBookings(),
    preloaded.ready ? Promise.resolve(preloaded.ready) : readyOn(from),
    preloaded.openIssues
      ? Promise.resolve(preloaded.openIssues)
      : openGuestIssues(settings.projectKey).catch(() => [] as OpenIssue[]),
  ]);

  const urgentUnits = new Set<string>();
  for (const issue of openIssues) {
    if (!issue.labels.includes('urgency-urgent')) continue;
    for (const label of issue.labels) {
      if (label.startsWith('unit-')) urgentUnits.add(label.slice('unit-'.length));
    }
  }

  const scope = filterProp ? [filterProp] : props;
  const candidates: FreeUnitOption[] = [];

  for (const prop of scope) {
    for (const u of prop.units) {
      if (near && u.id === near.id) continue;
      if (u.sleeps < guestsCount) continue;
      if (urgentUnits.has(u.id)) continue;

      const overlaps = bookings.some((b) => b.unitId === u.id && b.checkIn < to && from < b.checkOut);
      if (overlaps) continue;

      const hadPriorCheckout = bookings.some((b) => b.unitId === u.id && b.checkOut <= from);
      const needsClean = hadPriorCheckout && !ready[u.id];

      candidates.push({
        unitId: u.id,
        unit: u.name,
        propertyId: prop.id,
        property: prop.name,
        kind: prop.kind,
        sleeps: u.sleeps,
        needsClean,
      });
    }
  }

  candidates.sort((a, b) => {
    if (near) {
      const samePropA = a.propertyId === near.property.id ? 0 : 1;
      const samePropB = b.propertyId === near.property.id ? 0 : 1;
      if (samePropA !== samePropB) return samePropA - samePropB;

      const sameKindA = a.kind === near.property.kind ? 0 : 1;
      const sameKindB = b.kind === near.property.kind ? 0 : 1;
      if (sameKindA !== sameKindB) return sameKindA - sameKindB;
    }
    const cleanA = a.needsClean ? 1 : 0;
    const cleanB = b.needsClean ? 1 : 0;
    if (cleanA !== cleanB) return cleanA - cleanB;
    return a.property.localeCompare(b.property) || a.unit.localeCompare(b.unit);
  });

  const top = candidates.slice(0, 5);
  if (!top.length) {
    return {
      ok: true,
      from,
      nights: nightsCount,
      guests: guestsCount,
      units: [],
      message: `No free units fit ${guestsCount} guest(s) from ${prettyDate(from)} for ${nightsCount} night(s).`,
    };
  }

  return {
    ok: true,
    from,
    nights: nightsCount,
    guests: guestsCount,
    units: top,
    message:
      `Free units from ${prettyDate(from)} (${nightsCount} night(s), ${guestsCount}+ guests): ` +
      top
        .map((u) => `${u.unit} at ${u.property} (sleeps ${u.sleeps}, ${u.needsClean ? 'needs clean before check-in' : 'ready'})`)
        .join('; ') +
      '.',
  };
}

export async function findFreeUnits(payload: Input & Record<string, unknown>) {
  console.time('action:find-free-units');
  try {
    return await findFreeUnitsCore(payload);
  } catch (e) {
    console.error('find-free-units failed', e);
    return {
      ok: false,
      message: `Host Desk could not search free units: ${String(e).slice(0, 200)}. Check Host Desk > Setup and try again.`,
    };
  } finally {
    console.timeEnd('action:find-free-units');
  }
}
