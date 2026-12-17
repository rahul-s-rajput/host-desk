// Generates two-and-a-half weeks of fictional bookings around "today", so the
// demo always has check-outs tomorrow whatever day a judge installs it.
//
// A few stays are forced so the video script always works:
//   - Room 2 has a guest in today (the geyser scene).
//   - Studio A5 has a guest checking out today and a new guest checking in today (at-risk arrival).
//   - Studio A2 is kept free from today until today+3 (rescue move target).
//   - Room 1, Studio A3, Suite 4 and Deodar check out tomorrow.
//   - Studio A3 has a new guest arriving tomorrow (a same-day turnover).
// The rest is random but repeatable (seeded), so reloading gives the same data.

import { addDays } from '../lib/dates';
import type { Booking, Property, Unit } from '../lib/types';

const NAMES = [
  'Aarav K.', 'Meher S.', 'Kabir D.', 'Ishita R.', 'Vihaan M.', 'Anaya P.', 'Reyansh T.', 'Saanvi B.',
  'Arjun N.', 'Kiara G.', 'Dev A.', 'Myra J.', 'Rohan V.', 'Tara C.', 'Neil H.', 'Zoya F.',
  'Emma L.', 'Lucas W.', 'Sofia B.', 'Noah R.', 'Hana Y.', 'Omar Q.', 'Priya L.', 'Jasleen K.',
  'Nikhil S.', 'Rhea M.', 'Karan P.', 'Diya V.', 'Siddharth T.', 'Nisha G.', 'Varun C.', 'Kavya N.',
  'Samir B.', 'Aditi H.', 'Vivaan R.', 'Naina D.', 'Liam K.', 'Chloe P.', 'Mateo S.', 'Nora F.',
  'Oliver T.', 'Maya W.', 'Ethan J.', 'Aria C.', 'Zain A.', 'Leila M.', 'Harsh G.', 'Tanya R.',
];
const CHANNELS: Booking['channel'][] = ['Airbnb', 'Airbnb', 'Booking.com', 'Direct', 'MakeMyTrip'];

/** Small deterministic random generator (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Stay {
  checkIn: string;
  checkOut: string;
}

function forcedStays(unitId: string, today: string): Stay[] {
  const d = (n: number) => addDays(today, n);
  switch (unitId) {
    case 'MOH-R2':
      return [{ checkIn: d(-1), checkOut: d(2) }];
    case 'AER-A5':
      return [
        { checkIn: d(-2), checkOut: d(0) },
        { checkIn: d(0), checkOut: d(3) },
      ];
    case 'MOH-R1':
      return [{ checkIn: d(-2), checkOut: d(1) }];
    case 'AER-A3':
      return [
        { checkIn: d(-1), checkOut: d(1) },
        { checkIn: d(1), checkOut: d(4) },
      ];
    case 'S17-4':
      return [{ checkIn: d(-3), checkOut: d(1) }];
    case 'PRC-DEO':
      return [{ checkIn: d(-1), checkOut: d(1) }];
    default:
      return [];
  }
}

function forcedFree(unitId: string, today: string): Stay[] {
  const d = (n: number) => addDays(today, n);
  if (unitId === 'AER-A2') return [{ checkIn: d(0), checkOut: d(3) }];
  return [];
}

function pickGuestName(existing: Booking[], stay: Stay, nameRoll: number): string {
  const busy = new Set(
    existing
      .filter((b) => b.checkIn <= stay.checkOut && stay.checkIn <= b.checkOut)
      .map((b) => b.guest),
  );
  const start = Math.floor(nameRoll * NAMES.length);
  for (let i = 0; i < NAMES.length; i++) {
    const candidate = NAMES[(start + i) % NAMES.length];
    if (!busy.has(candidate)) return candidate;
  }
  return NAMES[start];
}

export function generateBookings(properties: Property[], today: string): Booking[] {
  const start = addDays(today, -4);
  const end = addDays(today, 14);
  const out: Booking[] = [];
  let seq = 1001;
  let unitIndex = 0;

  const push = (u: Unit, stay: Stay, r: () => number) => {
    const nameRoll = r();
    const guests = Math.max(1, Math.ceil(r() * u.sleeps));
    const channel = CHANNELS[Math.floor(r() * CHANNELS.length)];
    out.push({
      id: `BK-${seq++}`,
      unitId: u.id,
      propertyId: u.propertyId,
      guest: pickGuestName(out, stay, nameRoll),
      guests,
      channel,
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
    });
  };

  for (const p of properties) {
    for (const u of p.units) {
      const r = rng(7919 * (unitIndex + 1));
      unitIndex++;
      const forced = forcedStays(u.id, today).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
      const free = forcedFree(u.id, today).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
      // Hills cottages book longer weekend stays, city studios shorter ones.
      const maxNights = p.kind === 'Cottages' ? 4 : 3;
      let cursor = addDays(start, Math.floor(r() * 2));

      while (cursor < end) {
        const insideFree = free.find((f) => f.checkIn <= cursor && cursor < f.checkOut);
        if (insideFree) {
          cursor = insideFree.checkOut;
          continue;
        }
        const next = forced.find((f) => f.checkIn >= cursor);
        const nextFree = free.find((f) => f.checkIn >= cursor);
        const len = 1 + Math.floor(r() * maxNights);
        const proposedOut = addDays(cursor, len);
        if (next && (!nextFree || next.checkIn <= nextFree.checkIn) && proposedOut > next.checkIn) {
          if (cursor < next.checkIn) push(u, { checkIn: cursor, checkOut: next.checkIn }, r);
          push(u, next, r);
          forced.splice(forced.indexOf(next), 1);
          // Follow forced stays that start the same day the last one ends.
          cursor = next.checkOut;
          const chained = forced.find((f) => f.checkIn === cursor);
          if (chained) continue;
        } else if (nextFree && proposedOut > nextFree.checkIn) {
          if (cursor < nextFree.checkIn) push(u, { checkIn: cursor, checkOut: nextFree.checkIn }, r);
          cursor = nextFree.checkOut;
          continue;
        } else {
          push(u, { checkIn: cursor, checkOut: proposedOut }, r);
          cursor = proposedOut;
        }
        // Gap of 0 to 2 nights between stays, mostly 0 or 1.
        const roll = r();
        cursor = addDays(cursor, roll < 0.45 ? 0 : roll < 0.85 ? 1 : 2);
        // Never let a gap jump over the start of a forced stay.
        const upcoming = forced.find((f) => f.checkIn >= addDays(cursor, -2));
        if (upcoming && cursor > upcoming.checkIn) cursor = upcoming.checkIn;
      }
      // Any forced stay the loop didn't reach (should not happen, but keep the demo safe).
      for (const f of forced) push(u, f, r);
    }
  }
  return out;
}
