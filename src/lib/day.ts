// Builds the picture of one day across all properties. Used by the
// today-summary action (agent and MCP) and by the Today screen.

import { allBookings, getRoutine, listProperties, turnoversOn, matchProperty, readyOn } from './store';
import { openGuestIssues, issueStatuses, type OpenIssue } from './jira';
import { addDays, formatTime12, prettyDate } from './dates';
import { repeatFaults, stripUnitPrefix, type RepeatFaultGroup } from './insights';
import { arrivalRisks, type ArrivalRisk } from './risk';
import { boardCounts, buildBoard, type UnitTile } from './board';
import type { Booking, Property, Settings } from './types';

export interface DayRow {
  bookingId: string;
  unitId: string;
  unit: string;
  property: string;
  guest: string;
  guests: number;
  channel: string;
  checkIn: string;
  checkOut: string;
  sameDayTurn?: boolean; // check-out and a new check-in on the same day
}

export interface DayView {
  date: string;
  dateLabel: string;
  needsSetup: boolean;
  propertyFilter?: string;
  properties: { id: string; name: string }[];
  totals: { units: number; occupiedTonight: number; checkOuts: number; checkIns: number; sameDayTurns: number };
  checkOuts: DayRow[];
  checkIns: DayRow[];
  cleanings: { unit: string; property: string; issueKey: string; status: string; ready: boolean; assigneeId?: string }[];
  readyUnits: string[];
  risks: ArrivalRisk[];
  openIssues: OpenIssue[];
  repeatFaults: RepeatFaultGroup[];
  board: UnitTile[]; // every unit in view, coloured by state on the Today unit board
  escalated: OpenIssue[]; // urgent issues the hourly trigger escalated after no progress
  briefUrl?: string;
  warnings: string[];
  summary: string; // plain words, for the agent and MCP clients
}

/** "Room 2 (Mohali Homestay): Geyser not heating", for sentences read out by the agent and the daily brief. */
export function plainIssueTitle(i: { summary: string; unit?: string; property?: string }): string {
  if (!i.unit) return i.summary;
  return `${i.unit}${i.property ? ` (${i.property})` : ''}: ${i.summary}`;
}

/** The assignee in words. Said on every issue, so the agent never has to guess. */
export function assigneeWords(i: { assignee?: string }): string {
  return i.assignee ? `assigned to ${i.assignee}` : 'unassigned';
}

export interface WeekDayPoint {
  date: string;
  label: string;
  checkOuts: number;
  checkIns: number;
}

/** Counts check-outs and check-ins for 7 days starting on `startDate` using one bookings scan. */
export async function buildWeek(
  startDate: string,
  _settings: Settings,
  propertyText?: string,
): Promise<WeekDayPoint[]> {
  const allProps = await listProperties();
  const filterProp = propertyText ? matchProperty(allProps, propertyText) : undefined;
  const props = filterProp ? [filterProp] : allProps;
  const unitIds = new Set(props.flatMap((p) => p.units.map((u) => u.id)));
  const bookings = (await allBookings()).filter((b) => unitIds.has(b.unitId));

  const out: WeekDayPoint[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(startDate, i);
    out.push({
      date: d,
      label: prettyDate(d),
      checkOuts: bookings.filter((b) => b.checkOut === d).length,
      checkIns: bookings.filter((b) => b.checkIn === d).length,
    });
  }
  return out;
}

export async function buildDay(
  date: string,
  settings: Settings,
  propertyText?: string,
  opts: { asApp?: boolean } = {},
): Promise<DayView> {
  const allProps = await listProperties();
  const filterProp = propertyText ? matchProperty(allProps, propertyText) : undefined;
  const props = filterProp ? [filterProp] : allProps;
  const warnings: string[] = [];
  if (propertyText && !filterProp) warnings.push(`No property matched "${propertyText}", showing all.`);
  if (!allProps.length) warnings.push('No properties yet. Open Host Desk > Setup and press "Load sample rentals".');

  const unitIndex = new Map<string, { unit: string; property: Property }>();
  for (const p of props) for (const u of p.units) unitIndex.set(u.id, { unit: u.name, property: p });

  const bookings = (await allBookings()).filter((b) => unitIndex.has(b.unitId));
  const row = (b: Booking): DayRow => {
    const u = unitIndex.get(b.unitId)!;
    return {
      bookingId: b.id,
      unitId: b.unitId,
      unit: u.unit,
      property: u.property.name,
      guest: b.guest,
      guests: b.guests,
      channel: b.channel,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
    };
  };

  const checkInUnits = new Set(bookings.filter((b) => b.checkIn === date).map((b) => b.unitId));
  const checkOuts = bookings
    .filter((b) => b.checkOut === date)
    .map((b) => ({ ...row(b), sameDayTurn: checkInUnits.has(b.unitId) }));
  const checkOutUnits = new Set(checkOuts.map((r) => r.unitId));
  const checkIns = bookings
    .filter((b) => b.checkIn === date)
    .map((b) => ({ ...row(b), sameDayTurn: checkOutUnits.has(b.unitId) }));
  const occupiedTonight = new Set(bookings.filter((b) => b.checkIn <= date && b.checkOut > date).map((b) => b.unitId)).size;
  const sort = (a: DayRow, b: DayRow) => a.property.localeCompare(b.property) || a.unit.localeCompare(b.unit);
  checkOuts.sort(sort);
  checkIns.sort(sort);

  // Cleaning tasks already planned for this day, plus readiness and arrival risks
  const [turnovers, ready] = await Promise.all([
    turnoversOn(date).then((rows) => rows.filter((t) => unitIndex.has(t.unitId))),
    readyOn(date),
  ]);
  const readyUnits = Object.keys(ready).filter((id) => unitIndex.has(id));
  let statuses: Record<string, string> = {};
  try {
    statuses = await issueStatuses(turnovers.map((t) => t.issueKey), Boolean(opts.asApp));
  } catch (e) {
    warnings.push('Could not read cleaning task status from Jira.');
  }
  const cleanings = turnovers.map((t) => ({
    unit: unitIndex.get(t.unitId)!.unit,
    property: unitIndex.get(t.unitId)!.property.name,
    issueKey: t.issueKey,
    status: statuses[t.issueKey] ?? 'unknown',
    ready: Boolean(ready[t.unitId]),
    assigneeId: t.assigneeId,
  }));

  // Open guest issues (Jira). Filter to this property by label when filtering.
  let openIssues: OpenIssue[] = [];
  try {
    openIssues = await openGuestIssues(settings.projectKey, Boolean(opts.asApp));
    if (filterProp) openIssues = openIssues.filter((i) => i.labels.includes(`prop-${filterProp.id}`));
    // Unit and property come from labels. Older items also have them as a title prefix, which is dropped.
    openIssues = openIssues.map((i) => {
      const at = unitIndex.get(i.labels.find((l) => l.startsWith('unit-'))?.slice('unit-'.length) ?? '');
      return { ...i, summary: stripUnitPrefix(i.summary), unit: at?.unit, property: at?.property.name };
    });
  } catch (e) {
    warnings.push('Could not read open guest issues from Jira. Check the project in Setup.');
  }

  const board = buildBoard({ date, props, bookings, turnovers, statuses, ready, openIssues });
  const escalated = openIssues.filter((i) => i.labels.includes('escalated'));

  const risks = await arrivalRisks(date, settings, { props, bookings, turnovers, ready, openIssues });

  let repeats: RepeatFaultGroup[] = [];
  if (settings.projectKey) {
    try {
      const allRepeats = await repeatFaults(30, undefined, { asApp: opts.asApp, projectKey: settings.projectKey });
      repeats = allRepeats.filter((r) => unitIndex.has(r.unitId));
    } catch (e) {
      console.warn('buildDay: repeatFaults failed', String(e).slice(0, 150));
    }
  }
  const routine = await getRoutine(date).catch(() => undefined);

  const units = props.reduce((n, p) => n + p.units.length, 0);
  const sameDayTurns = checkOuts.filter((r) => r.sameDayTurn).length;
  const dateLabel = prettyDate(date);

  const lines: string[] = [];
  for (const i of escalated) lines.push(`Escalated: ${i.key}, ${plainIssueTitle(i)}, urgent with no progress, ${assigneeWords(i)}.`);
  for (const r of risks) {
    lines.push(`At risk: ${r.unit} (${r.property}), guest arrives ${formatTime12(r.checkInTime)}, ${r.reasons.join(', ')}.`);
  }
  lines.push(
    `${dateLabel}${filterProp ? ` at ${filterProp.name}` : ` across ${props.length} properties`}: ` +
      `${checkOuts.length} check-outs, ${checkIns.length} check-ins, ${occupiedTonight} of ${units} units occupied tonight.`,
  );
  const bc = boardCounts(board);
  lines.push(
    `Unit board: ${bc.ready} ready, ${bc.cleaning} cleaning, ${bc.issue} with an issue, ${bc.occupied} with a guest staying on, ${bc.vacant} empty tonight.`,
  );
  if (checkOuts.length) {
    lines.push(
      'Check-outs: ' +
        checkOuts.map((r) => `${r.unit} (${r.property})${r.sameDayTurn ? ' same-day turnover' : ''}`).join('; ') +
        '.',
    );
  }
  if (checkIns.length) lines.push('Check-ins: ' + checkIns.map((r) => `${r.unit} (${r.property}), ${r.guests} guests`).join('; ') + '.');
  const unplanned = checkOuts.filter((r) => !turnovers.some((t) => t.unitId === r.unitId));
  if (checkOuts.length) {
    lines.push(
      cleanings.length
        ? `Cleanings planned: ${cleanings.map((c) => `${c.unit} ${c.issueKey} (${c.ready ? 'ready' : c.status})`).join('; ')}.` +
            (unplanned.length ? ` Not planned yet: ${unplanned.map((r) => r.unit).join(', ')}.` : '')
        : 'No cleanings planned yet for these check-outs.',
    );
  }
  lines.push(
    openIssues.length
      ? `Open guest issues: ${openIssues.map((i) => `${i.key} ${plainIssueTitle(i)} (${i.status}, ${assigneeWords(i)})`).join('; ')}.`
      : 'No open guest issues.',
  );
  if (routine?.briefUrl) lines.push(`Daily brief: ${routine.briefUrl}`);
  if (warnings.length) lines.push(`Notes: ${warnings.join(' ')}`);

  return {
    date,
    dateLabel,
    needsSetup: !settings.projectKey && !allProps.length,
    propertyFilter: filterProp?.name,
    properties: allProps.map((p) => ({ id: p.id, name: p.name })),
    totals: { units, occupiedTonight, checkOuts: checkOuts.length, checkIns: checkIns.length, sameDayTurns },
    checkOuts,
    checkIns,
    cleanings,
    readyUnits,
    risks,
    openIssues,
    repeatFaults: repeats,
    board,
    escalated,
    briefUrl: routine?.briefUrl,
    warnings,
    summary: lines.join('\n'),
  };
}
