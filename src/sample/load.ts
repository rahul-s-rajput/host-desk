// "Load sample rentals": fills Forge storage with the sample properties and
// bookings, creates one house manual page per property in Confluence, and opens
// two guest issues in Jira so the Today screen has something on it.
// Safe to press twice: pages are found by title and reused.

import { saveProperty, replaceAllBookings, saveManualText, markSampleLoaded, getSettings, listProperties } from '../lib/store';
import { addUnitStatusMacro, findPageByTitle, createPage, MANUAL_LABEL, propertyLabel, spaceIdForKey } from '../lib/confluence';
import { createWorkItem, existingSampleIssues, transitionToDone } from '../lib/jira';
import { peopleFor } from '../lib/teams';
import { todayIn } from '../lib/dates';
import { SAMPLE_PROPERTIES } from './properties';
import { generateBookings } from './bookings';
import { manualStorage, manualMarkdown, manualTitle } from './manuals';

export interface LoadReport {
  properties: number;
  units: number;
  bookings: number;
  pagesCreated: number;
  pagesReused: number;
  issuesCreated: string[];
  pastIssuesCreated: number; // closed sample faults (repair history); the rest of issuesCreated are open
  warnings: string[];
}

export async function loadSampleRentals(): Promise<LoadReport> {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const warnings: string[] = [];
  const existing = new Map((await listProperties()).map((p) => [p.id, p]));

  let pagesCreated = 0;
  let pagesReused = 0;
  let spaceId = settings.spaceId;
  if (!spaceId && settings.spaceKey) {
    try {
      spaceId = await spaceIdForKey(settings.spaceKey);
    } catch (e) {
      warnings.push(`Could not find the Confluence space: ${String(e).slice(0, 150)}`);
    }
  }
  if (!spaceId) warnings.push('No Confluence space set, so house manuals are kept in Host Desk storage only.');

  for (const base of SAMPLE_PROPERTIES) {
    const p = { ...base, units: base.units.map((u) => ({ ...u })), ...pick(existing.get(base.id)) };
    await saveManualText(p.id, manualMarkdown(p));

    if (spaceId) {
      try {
        const title = manualTitle(p);
        const found = await findPageByTitle(spaceId, title);
        if (found) {
          p.manualPageId = found.id;
          p.manualPageUrl = found.url;
          pagesReused++;
        } else {
          const page = await createPage({
            spaceId,
            title,
            storage: manualStorage(p),
            labels: [MANUAL_LABEL, propertyLabel(p.id), 'host-desk'],
          });
          p.manualPageId = page.id;
          p.manualPageUrl = page.url;
          pagesCreated++;
        }
        try {
          await addUnitStatusMacro(p.manualPageId!);
        } catch (e) {
          warnings.push(`Live unit status not added to the ${p.name} manual. Add it by typing /Host Desk unit status on the page. ${String(e).slice(0, 100)}`);
        }
      } catch (e) {
        warnings.push(`House manual page for ${p.name} not created: ${String(e).slice(0, 150)}`);
      }
    }
    await saveProperty(p);
  }

  const bookings = generateBookings(SAMPLE_PROPERTIES, today);
  await replaceAllBookings(bookings);

  // Two open sample guest issues + two closed past Studio A5 AC faults.
  // Checks only sample-labelled items so non-sample open issues never block loading.
  const issuesCreated: string[] = [];
  let pastIssuesCreated = 0;
  if (settings.projectKey) {
    try {
      const existingSamples = await existingSampleIssues(settings.projectKey);
      const repairs = await peopleFor('repairs', settings);
      const repairsAssignee = repairs.members[0];
      const openSamples = [
        {
          summary: 'AC wall controller not responding',
          description: 'Guest says the AC does not respond to the wall controller by the door. Remote batteries already changed.\n\nSample issue created by Host Desk.',
          labels: ['host-desk', 'guest-issue', 'unit-AER-A5', 'prop-aerocity-studios', 'urgency-normal', 'sample'],
          priority: 'Medium' as const,
          assigneeId: repairsAssignee,
        },
        {
          summary: 'Bathroom tap dripping',
          description: 'Slow drip from the hot tap in the Oak cottage bathroom. Not urgent.\n\nSample issue created by Host Desk.',
          labels: ['host-desk', 'guest-issue', 'unit-PRC-OAK', 'prop-pine-ridge', 'urgency-low', 'sample'],
          priority: 'Low' as const,
          assigneeId: repairsAssignee,
        },
      ];
      for (const sample of openSamples) {
        if (existingSamples.openSummaries.has(sample.summary)) continue;
        const item = await createWorkItem(settings, sample);
        issuesCreated.push(item.key);
      }

      // Two closed past AC faults on Studio A5 so repeat-fault history exists.
      const pastLabels = ['host-desk', 'guest-issue', 'unit-AER-A5', 'prop-aerocity-studios', 'urgency-normal', 'sample'];
      for (const past of [
        {
          summary: 'AC not cooling',
          description: 'Past AC fault: condenser cleaned and filter washed.\n\nSample issue created by Host Desk.',
        },
        {
          summary: 'AC remote not pairing',
          description: 'Past AC fault: remote replaced and paired with indoor unit.\n\nSample issue created by Host Desk.',
        },
      ]) {
        if (existingSamples.allSummaries.has(past.summary)) continue;
        const item = await createWorkItem(settings, {
          ...past,
          labels: pastLabels,
          priority: 'Medium',
          assigneeId: repairsAssignee,
        });
        await transitionToDone(item.key);
        issuesCreated.push(item.key);
        pastIssuesCreated += 1;
      }
    } catch (e) {
      warnings.push(`Sample guest issues not created: ${String(e).slice(0, 150)}`);
    }
  } else {
    warnings.push('No Jira project set, so no sample guest issues were created.');
  }

  await markSampleLoaded();
  return {
    properties: SAMPLE_PROPERTIES.length,
    units: SAMPLE_PROPERTIES.reduce((n, p) => n + p.units.length, 0),
    bookings: bookings.length,
    pagesCreated,
    pagesReused,
    issuesCreated,
    pastIssuesCreated,
    warnings,
  };
}

/** Keeps page links from an earlier load. */
function pick(p?: { manualPageId?: string; manualPageUrl?: string }) {
  return p?.manualPageId ? { manualPageId: p.manualPageId, manualPageUrl: p.manualPageUrl } : {};
}
