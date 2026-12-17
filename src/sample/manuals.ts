// House manual content for the sample properties. "Load sample rentals" turns
// each into a Confluence page (labelled house-manual and hd-<propertyId>) and
// also keeps a plain-text copy in KVS as a fallback for find-answer.
//
// All fictional. Wi-Fi passwords and lockbox codes are made up for the demo.

import type { Property } from '../lib/types';

interface Section {
  heading: string;
  lines: string[]; // each line is a paragraph; lines starting with "- " become list items
}

const common = (p: Property): Section[] => [
  {
    heading: 'Check-in and check-out',
    lines: [
      `Check-in is from ${p.checkInTime}. Check-out is by ${p.checkOutTime}.`,
      '- Early check-in or late check-out depends on the cleaning plan for that day. Ask the on-duty host before promising it.',
      '- If a unit has a same-day turnover, late check-out is not possible.',
      '- Keys: the lockbox code is sent to the guest on the morning of arrival. Never share it in a public review reply.',
    ],
  },
  {
    heading: 'House rules',
    lines: [
      '- Quiet hours are 10 PM to 7 AM.',
      '- No smoking inside the units. Balconies and the garden are fine.',
      '- Registered guests only. Visitors must leave by 9 PM.',
      '- Guests must show a government photo ID at check-in, as required by local police rules for short stays.',
    ],
  },
  {
    heading: 'Emergencies',
    lines: [
      'For fire, medical or police emergencies, call 112 first, then the on-duty host.',
      '- Nearest hospital and pharmacy are listed on the welcome card in each unit.',
      '- A fire extinguisher is in every kitchen and on every landing.',
    ],
  },
];

const MANUALS: Record<string, Section[]> = {
  'moh-homestay': [
    {
      heading: 'About this property',
      lines: [
        'A 4-room homestay in Phase 3B2, Mohali, run by three partners who share the on-duty phone by day of the week.',
        'Breakfast (parathas, poha or toast) is served 8 to 10 AM in the dining room on the ground floor.',
      ],
    },
    {
      heading: 'Wi-Fi',
      lines: [
        'Network: MohaliHomestay. Password: chai-and-parathas-24.',
        '- The router is in the hallway cupboard next to Room 1. If the internet is down, switch the router off at the wall, wait 30 seconds and switch it on. It takes 2 minutes to come back.',
        '- If the red light stays on after a restart, the line is down. Log an issue with urgency normal and offer the guest the mobile hotspot kept at the dining room desk.',
      ],
    },
    {
      heading: 'Hot water and geyser',
      lines: [
        'Each room has its own 15 litre geyser. It takes about 20 minutes to heat after switching on.',
        '- Step 1: check the geyser switch is on and its small orange light glows. In Rooms 1, 3 and 4 the switch is outside the bathroom door. In Room 2 the switch is inside the bathroom, behind the door.',
        '- Step 2: if the light is off with the switch on, check the MCB marked "Geysers R1-R4" in the distribution box by the main door. Push it back up once.',
        '- Step 3: if the MCB trips again, do not reset it a second time. Log an urgent issue for the repairs team and offer the guest hot water from the kitchen geyser in the meantime.',
        '- Never ask a guest to open the geyser cover.',
      ],
    },
    {
      heading: 'Power cuts and inverter',
      lines: [
        'The inverter keeps lights, fans and Wi-Fi running during cuts for about 4 hours. ACs and geysers do not run on the inverter.',
        '- If everything is off, check the main MCB in the distribution box by the main door.',
      ],
    },
    {
      heading: 'AC and heaters',
      lines: [
        'Rooms 1 to 4 have split ACs with remotes in the bedside drawer. Set 24 degrees for best cooling.',
        '- In winter, oil heaters are in the store room under the stairs. One per room on request.',
        '- If an AC remote stops working, try the spare batteries in the dining room desk drawer before logging an issue.',
      ],
    },
    {
      heading: 'Parking',
      lines: ['Two car spaces in the front driveway, first come first served. Bikes can park inside the gate.'],
    },
    {
      heading: 'Kitchen',
      lines: [
        'Guests can use the ground floor kitchen from 11 AM to 9 PM. Tea, coffee and filtered RO water are free.',
        '- The gas cylinder valve is under the sink. Turn it off at night.',
      ],
    },
  ],

  'aerocity-studios': [
    {
      heading: 'About this property',
      lines: [
        'Six serviced studios on Airport Road, Mohali, 10 minutes from Chandigarh airport. Each has a kitchenette, a work desk and a washing machine.',
      ],
    },
    {
      heading: 'Self check-in',
      lines: [
        'Guests let themselves in with the smart lock. The code is sent by message on the morning of arrival and stops working at check-out time.',
        '- If the keypad does not respond, the batteries are low. The physical key is in the lockbox by the lift, code sent with the arrival message.',
        '- If both fail, log an urgent issue: the guest is locked out.',
      ],
    },
    {
      heading: 'Wi-Fi',
      lines: [
        'Each studio has its own network named after the studio, for example Aerocity-A3. Password: fly-high-2026.',
        '- The router is on the shelf above the TV. Restart it at the plug and wait 2 minutes.',
      ],
    },
    {
      heading: 'Hot water',
      lines: [
        'Hot water comes from an instant geyser above the bathroom door. The switch is next to the bathroom light switch and has a red light.',
        '- If the water is lukewarm, open the hot tap fully: the instant geyser only heats at high flow.',
        '- If there is no light with the switch on, log an issue for the repairs team.',
      ],
    },
    {
      heading: 'AC',
      lines: [
        'The AC remote is in the bedside drawer. If the AC beeps but does not cool, the filter may need cleaning: log an issue with urgency normal.',
        '- Studio A5 has a newer AC with a separate wall controller next to the door.',
      ],
    },
    {
      heading: 'Laundry and parking',
      lines: [
        'Washing machine detergent is under the kitchen sink. Use the quick 30 minute cycle.',
        '- One basement parking slot per studio, numbered the same as the studio.',
      ],
    },
  ],

  'sec17-suites': [
    {
      heading: 'About this property',
      lines: [
        'Five suites above a bookshop in Sector 17, Chandigarh, a short walk from the Sector 17 plaza. Suite 5 is a two-bedroom on the top floor.',
      ],
    },
    {
      heading: 'Arrival',
      lines: [
        'The building door opens with the code sent on the morning of arrival. The front desk on the first floor is staffed from 9 AM to 7 PM.',
        '- After 7 PM, keys for late arrivals are in the lockbox by the first floor desk.',
        '- Suite 5 has no lift for the last half flight of stairs. Offer help with bags.',
      ],
    },
    {
      heading: 'Wi-Fi',
      lines: ['Network: S17-Suites. Password: plaza-walk-17. The router is in the corridor ceiling, so guests cannot restart it: log an issue if it is down.'],
    },
    {
      heading: 'Hot water and heating',
      lines: [
        'Each suite has a 25 litre geyser with a timer on the bathroom wall. If the water is cold, check the timer is set to ON, not AUTO.',
        '- In winter each suite has a wall-mounted heater. The remote is in the wardrobe.',
      ],
    },
    {
      heading: 'Parking',
      lines: ['No private parking. Guests use the paid Sector 17 multi-level parking, 3 minutes away on foot.'],
    },
  ],

  'pine-ridge': [
    {
      heading: 'About this property',
      lines: [
        'Four cottages on the Upper Mall side of Kasauli, in the pine forest, with views towards the plains. Nights are cold from November to March.',
      ],
    },
    {
      heading: 'Getting there and parking',
      lines: [
        'The last 300 metres is a narrow lane. Cars park at the property gate, and the caretaker helps with bags.',
        '- Rhododendron is the lowest cottage, 40 steps down from parking. Warn guests with heavy bags or elderly guests.',
      ],
    },
    {
      heading: 'Heating and fireplace',
      lines: [
        'Every cottage has an oil heater. Deodar and Rhododendron also have a fireplace.',
        '- Firewood is stacked by each cottage door. The caretaker lights the first fire on request.',
        '- Always open the fireplace damper (the lever inside the chimney) before lighting. Never leave a fire burning overnight.',
      ],
    },
    {
      heading: 'Hot water',
      lines: [
        'Each cottage has a 25 litre geyser. In very cold weather the pipes can freeze in the early morning: let the hot tap run for a minute.',
        '- If there is no hot water by 9 AM, log an issue with urgency normal for the caretaker.',
      ],
    },
    {
      heading: 'Power cuts',
      lines: [
        'Power cuts are common in the hills, especially in storms. The cottages have an inverter for lights and Wi-Fi only.',
        '- Torches and candles are in the top kitchen drawer.',
      ],
    },
    {
      heading: 'Wi-Fi and phone signal',
      lines: [
        'Network: PineRidge. Password: deodar-mist-77. The signal is weaker in Rhododendron. A booster is on the window sill.',
        '- Mobile signal is best for Jio and Airtel near the gate.',
      ],
    },
    {
      heading: 'Monkeys and safety',
      lines: [
        'Keep windows and the kitchen door closed. Monkeys come in for food.',
        '- Do not feed them. Keep food inside.',
      ],
    },
  ],
};

function unitSection(p: Property): Section | undefined {
  const withNotes = p.units.filter((u) => u.notes);
  if (!withNotes.length) return undefined;
  return { heading: 'Unit notes', lines: withNotes.map((u) => `- ${u.name}: ${u.notes}`) };
}

function sectionsFor(p: Property): Section[] {
  const own = MANUALS[p.id] ?? [{ heading: 'About this property', lines: [`${p.name} in ${p.city}.`] }];
  const units = unitSection(p);
  return [...own, ...(units ? [units] : []), ...common(p)];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Confluence storage format (XHTML). */
export function manualStorage(p: Property): string {
  const parts: string[] = [
    `<p><em>House manual for ${esc(p.name)}, ${esc(p.area)}, ${esc(p.city)}. Host Desk answers guest questions from this page, so keep it up to date.</em></p>`,
  ];
  for (const s of sectionsFor(p)) {
    parts.push(`<h2>${esc(s.heading)}</h2>`);
    let list: string[] = [];
    const flush = () => {
      if (list.length) parts.push(`<ul>${list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>`);
      list = [];
    };
    for (const line of s.lines) {
      if (line.startsWith('- ')) list.push(line.slice(2));
      else {
        flush();
        parts.push(`<p>${esc(line)}</p>`);
      }
    }
    flush();
  }
  parts.push(`<h2>Units</h2><p>${p.units.map((u) => esc(u.name)).join(', ')}</p>`);
  return parts.join('\n');
}

/** Plain-text copy ("## Heading" blocks) kept in KVS for the fallback search. */
export function manualMarkdown(p: Property): string {
  return sectionsFor(p)
    .map((s) => `## ${s.heading}\n${s.lines.join('\n')}`)
    .join('\n');
}

export const manualTitle = (p: Property) => `House manual: ${p.name}`;
