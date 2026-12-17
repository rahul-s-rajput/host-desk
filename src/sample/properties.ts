// Sample portfolio for the demo: a small Tricity property manager.
// Everything here is fictional. No real guests, addresses, phone numbers or passwords.
//
// The first property is the story that opens the video: a 4-room homestay run by
// three partners. The rest show the same app working for a 19-unit portfolio.
// The code works for any number of properties and units.

import type { Property } from '../lib/types';

export const SAMPLE_PROPERTIES: Property[] = [
  {
    id: 'moh-homestay',
    name: 'Mohali Homestay',
    city: 'Mohali',
    area: 'Phase 3B2',
    kind: 'Homestay',
    checkInTime: '13:00',
    checkOutTime: '11:00',
    units: [
      { id: 'MOH-R1', name: 'Room 1', propertyId: 'moh-homestay', sleeps: 2, aliases: ['r1', 'room one'] },
      {
        id: 'MOH-R2',
        name: 'Room 2',
        propertyId: 'moh-homestay',
        sleeps: 2,
        aliases: ['r2', 'room two'],
        notes: 'Geyser switch is inside the bathroom, behind the door.',
      },
      { id: 'MOH-R3', name: 'Room 3', propertyId: 'moh-homestay', sleeps: 3, aliases: ['r3', 'room three', 'family room'] },
      { id: 'MOH-R4', name: 'Room 4', propertyId: 'moh-homestay', sleeps: 2, aliases: ['r4', 'room four', 'terrace room'] },
    ],
  },
  {
    id: 'aerocity-studios',
    name: 'Aerocity Studios',
    city: 'Mohali',
    area: 'Airport Road',
    kind: 'Studios',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    units: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map((code) => ({
      id: `AER-${code}`,
      name: `Studio ${code}`,
      propertyId: 'aerocity-studios',
      sleeps: 2,
      aliases: [code.toLowerCase()],
    })),
  },
  {
    id: 'sec17-suites',
    name: 'Sector 17 Suites',
    city: 'Chandigarh',
    area: 'Sector 17',
    kind: 'Suites',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    units: [1, 2, 3, 4, 5].map((n) => ({
      id: `S17-${n}`,
      name: `Suite ${n}`,
      propertyId: 'sec17-suites',
      sleeps: n === 5 ? 4 : 2,
      aliases: [`s${n}`],
      notes: n === 5 ? 'Two-bedroom suite on the top floor, no lift to the last half flight.' : undefined,
    })),
  },
  {
    id: 'pine-ridge',
    name: 'Pine Ridge Cottages',
    city: 'Kasauli',
    area: 'Upper Mall',
    kind: 'Cottages',
    checkInTime: '12:00',
    checkOutTime: '10:00',
    units: [
      { id: 'PRC-DEO', name: 'Deodar', propertyId: 'pine-ridge', sleeps: 4, aliases: ['deodar cottage'] },
      { id: 'PRC-PIN', name: 'Pine', propertyId: 'pine-ridge', sleeps: 2, aliases: ['pine cottage'] },
      { id: 'PRC-OAK', name: 'Oak', propertyId: 'pine-ridge', sleeps: 2, aliases: ['oak cottage'] },
      {
        id: 'PRC-RHO',
        name: 'Rhododendron',
        propertyId: 'pine-ridge',
        sleeps: 4,
        aliases: ['rhodo', 'rhododendron cottage'],
        notes: 'Lowest cottage, 40 steps down from parking.',
      },
    ],
  },
];
