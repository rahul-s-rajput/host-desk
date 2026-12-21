// Arrival risk checks: warns when a unit with a check-in on `date` has an open
// guest issue or an unfinished same-day turnover cleaning.

import { allBookings, listProperties, readyOn, turnoversOn } from './store';
import { openGuestIssues, type OpenIssue } from './jira';
import { formatTime12, nights, parseHHMM } from './dates';
import { findFreeUnitsCore } from '../actions/findFreeUnits';
import type { Booking, Property, ReadyRecord, Settings, TurnoverRecord, Unit } from './types';

export interface ArrivalRisk {
  unit: string;
  unitId: string;
  property: string;
  checkInTime: string;
  guest: string;
  level: 'high' | 'medium' | 'low';
  reasons: string[];
  issueKeys: string[];
  suggestion: string;
  alternatives: string[];
}

export interface RiskPreloaded {
  props?: Property[];
  bookings?: Booking[];
  turnovers?: TurnoverRecord[];
  ready?: Record<string, ReadyRecord>;
  openIssues?: OpenIssue[];
}

/** Evaluates arrival risk for every check-in on `date`. */
export async function arrivalRisks(
  date: string,
  settings: Settings,
  preloaded: RiskPreloaded = {},
): Promise<ArrivalRisk[]> {
  const props = preloaded.props ?? (await listProperties());
  if (!props.length) return [];

  const unitMap = new Map<string, { unit: Unit; property: Property }>();
  for (const p of props) {
    for (const u of p.units) unitMap.set(u.id, { unit: u, property: p });
  }

  const [bookings, turnovers, ready, openIssues] = await Promise.all([
    preloaded.bookings ? Promise.resolve(preloaded.bookings) : allBookings(),
    preloaded.turnovers ? Promise.resolve(preloaded.turnovers) : turnoversOn(date),
    preloaded.ready ? Promise.resolve(preloaded.ready) : readyOn(date),
    preloaded.openIssues
      ? Promise.resolve(preloaded.openIssues)
      : openGuestIssues(settings.projectKey).catch(() => [] as OpenIssue[]),
  ]);

  const checkOutUnits = new Set(bookings.filter((b) => b.checkOut === date).map((b) => b.unitId));
  const checkIns = bookings.filter((b) => b.checkIn === date && unitMap.has(b.unitId));
  const turnoverByUnit = new Map(turnovers.map((t) => [t.unitId, t]));

  const risks: ArrivalRisk[] = [];
  for (const b of checkIns) {
    const { unit, property } = unitMap.get(b.unitId)!;
    const reasons: string[] = [];
    const issueKeys: string[] = [];
    let level: 'high' | 'medium' | 'low' | undefined;

    const unitIssues = openIssues.filter((i) => i.labels.includes(`unit-${unit.id}`));
    for (const issue of unitIssues) {
      const cleanSummary = issue.summary.replace(/^\[[^\]]+\]\s*/, '');
      reasons.push(`Open issue ${issue.key}: ${cleanSummary}`);
      issueKeys.push(issue.key);
      if (issue.labels.includes('urgency-urgent') || issue.labels.includes('urgency-normal')) {
        level = 'high';
      } else if (issue.labels.includes('urgency-low')) {
        level = level ?? 'medium';
      } else {
        level = 'high';
      }
    }

    const sameDayTurn = checkOutUnits.has(unit.id);
    const isReady = Boolean(ready[unit.id]);
    const timeLabel = formatTime12(property.checkInTime);

    if (sameDayTurn && !isReady) {
      const turnover = turnoverByUnit.get(unit.id);
      if (!turnover) {
        level = level ?? 'medium';
        reasons.push('Cleaning not planned for same-day turnover');
      } else {
        level = level ?? 'medium';
        reasons.push(`Cleaning ${turnover.issueKey} not done yet`);
      }
    }

    if (!reasons.length) continue;

    let suggestion: string;
    if (issueKeys.length && sameDayTurn && !isReady) {
      suggestion = `Get ${issueKeys.join(', ')} fixed and clean before ${timeLabel}, or move the guest.`;
    } else if (issueKeys.length) {
      suggestion = `Get ${issueKeys.join(', ')} fixed before ${timeLabel} or move the guest.`;
    } else {
      suggestion = `Prioritize cleaning before ${timeLabel} check-in.`;
    }

    let alternatives: string[] = [];
    if ((level ?? 'low') === 'high') {
      const freeRes = await findFreeUnitsCore(
        {
          from: date,
          nights: Math.max(1, nights(b.checkIn, b.checkOut)),
          guests: b.guests,
          nearUnit: unit.name,
        },
        { props, bookings, ready, openIssues },
      );
      alternatives = (freeRes.units ?? []).slice(0, 2).map((u) => u.unit);
    }

    risks.push({
      unit: unit.name,
      unitId: unit.id,
      property: property.name,
      checkInTime: property.checkInTime,
      guest: b.guest,
      level: level ?? 'low',
      reasons,
      issueKeys,
      suggestion,
      alternatives,
    });
  }

  const rank: Record<'high' | 'medium' | 'low', number> = { high: 0, medium: 1, low: 2 };
  return risks.sort(
    (a, b) =>
      rank[a.level] - rank[b.level] ||
      parseHHMM(a.checkInTime) - parseHHMM(b.checkInTime) ||
      a.property.localeCompare(b.property) ||
      a.unit.localeCompare(b.unit),
  );
}
