// Unit board: one tile per unit with its state on a day. Pure logic, used by
// buildDay (Today screen, agent, MCP), the dashboard gadget and the Confluence
// unit status macro, so all of them agree on what "ready" means.

import type { OpenIssue } from './jira';
import type { Booking, Property } from './types';

export type UnitState = 'issue' | 'cleaning' | 'ready' | 'occupied' | 'vacant';

export interface UnitTile {
  unitId: string;
  unit: string;
  propertyId: string;
  property: string;
  state: UnitState;
  label: string; // short state word for the tile
  detail: string; // one plain sentence for the tile and the unit modal
  guestNow?: string; // guest staying tonight
  arrival?: { guest: string; guests: number; channel: string; checkOut: string };
  departure?: { guest: string };
  cleaning?: { issueKey: string; status: string; assigneeId?: string };
  issues: { key: string; summary: string; urgent: boolean; escalated: boolean }[];
  manualUrl?: string;
}

export const STATE_LABEL: Record<UnitState, string> = {
  issue: 'Issue',
  cleaning: 'Cleaning',
  ready: 'Ready',
  occupied: 'Occupied',
  vacant: 'Vacant',
};

/**
 * State order, highest first: an open guest issue beats everything, then a
 * cleaning still to finish, then ready (cleaned, or nobody left today and a
 * guest arrives), then occupied (a guest stays tonight), then vacant.
 */
export function buildBoard(opts: {
  date: string;
  props: Property[];
  bookings: Booking[];
  turnovers: { unitId: string; issueKey: string; assigneeId?: string }[];
  statuses: Record<string, string>;
  ready: Record<string, unknown>;
  openIssues: OpenIssue[];
}): UnitTile[] {
  const { date, props, bookings, turnovers, statuses, ready, openIssues } = opts;
  const tiles: UnitTile[] = [];

  for (const p of props) {
    for (const u of p.units) {
      const mine = bookings.filter((b) => b.unitId === u.id);
      // Stay-over: arrived before today and still here tonight. Today's arrivals are counted separately.
      const staying = mine.find((b) => b.checkIn < date && b.checkOut > date);
      const arriving = mine.find((b) => b.checkIn === date);
      const leaving = mine.find((b) => b.checkOut === date);
      const turn = turnovers.find((t) => t.unitId === u.id);
      const turnStatus = turn ? statuses[turn.issueKey] ?? 'unknown' : undefined;
      const cleaned = Boolean(ready[u.id]) || /done|closed|resolved/i.test(turnStatus ?? '');
      const issues = openIssues
        .filter((i) => i.labels.includes(`unit-${u.id}`))
        .map((i) => ({
          key: i.key,
          summary: i.summary,
          urgent: i.labels.includes('urgency-urgent'),
          escalated: i.labels.includes('escalated'),
        }));

      let state: UnitState;
      let detail: string;
      if (issues.length) {
        state = 'issue';
        detail = `${issues.length} open guest issue${issues.length > 1 ? 's' : ''}${issues.some((i) => i.urgent) ? ', urgent' : ''}.`;
      } else if (leaving && !cleaned) {
        state = 'cleaning';
        detail = turn ? `Cleaning ${turn.issueKey} is ${turnStatus}.` : 'Guest leaves today, cleaning not planned yet.';
      } else if (cleaned || (arriving && !leaving)) {
        state = 'ready';
        detail = arriving ? `Ready for ${arriving.guest.replace(/\.$/, '')}.` : 'Cleaned and ready.';
      } else if (staying) {
        state = 'occupied';
        detail = `${staying.guest} stays until ${staying.checkOut}.`;
      } else {
        state = 'vacant';
        detail = 'No guest tonight.';
      }
      // A guest arriving into a unit that is not ready yet is worth saying on the tile.
      if (arriving && state !== 'ready') detail += ` ${arriving.guest} arrives today.`;

      tiles.push({
        unitId: u.id,
        unit: u.name,
        propertyId: p.id,
        property: p.name,
        state,
        label: STATE_LABEL[state],
        detail,
        guestNow: (staying ?? arriving)?.guest,
        arrival: arriving
          ? { guest: arriving.guest, guests: arriving.guests, channel: arriving.channel, checkOut: arriving.checkOut }
          : undefined,
        departure: leaving ? { guest: leaving.guest } : undefined,
        cleaning: turn ? { issueKey: turn.issueKey, status: turnStatus ?? 'unknown', assigneeId: turn.assigneeId } : undefined,
        issues,
        manualUrl: p.manualPageUrl,
      });
    }
  }
  return tiles;
}

/** Counts tiles per state, in board order. */
export function boardCounts(tiles: UnitTile[]): Record<UnitState, number> {
  const out: Record<UnitState, number> = { issue: 0, cleaning: 0, ready: 0, occupied: 0, vacant: 0 };
  for (const t of tiles) out[t.state]++;
  return out;
}
