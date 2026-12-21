// Hourly trigger. Every hour: urgent escalation (see escalate.ts).
// Once a day after the morning hour: the morning routine, which plans cleanings, comments on high-risk arrival issues, and
// publishes a daily brief Confluence page. Runs via hourly scheduledTrigger
// (no user context, asApp) or on demand from the Today/Setup screens (asUser).
//
// Docs:
//   https://developer.atlassian.com/platform/forge/manifest-reference/modules/scheduled-trigger/

import { planTurnoversCore } from '../actions/planTurnovers';
import { logActivity, type ActivityActor } from '../lib/activity';
import { createPage, findPageByTitle, spaceIdForKey, updatePage } from '../lib/confluence';
import { addDays, DEFAULT_TZ, nowMinutesIn, prettyDate, todayIn } from '../lib/dates';
import { buildDay, plainIssueTitle, type DayView } from '../lib/day';
import { addComment, displayName } from '../lib/jira';
import { getRoutine, getSettings, listGaps, listProperties, saveRoutine } from '../lib/store';
import type { ActionResult, ManualGap } from '../lib/types';
import { escalateStalledCore } from './escalate';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function listHtml(items: string[], emptyText: string): string {
  if (!items.length) return `<p>${escapeHtml(emptyText)}</p>`;
  return `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
}

async function resolveAssigneeNames(day: DayView, asAppMode: boolean): Promise<Map<string, string>> {
  const ids = Array.from(new Set(day.cleanings.map((c) => c.assigneeId).filter(Boolean) as string[]));
  const map = new Map<string, string>();
  await Promise.all(
    ids.map(async (id) => {
      const name = await displayName(id, asAppMode).catch(() => undefined);
      if (name) map.set(id, name);
    }),
  );
  return map;
}

function buildBriefStorage(opts: {
  day: DayView;
  assigneeNames: Map<string, string>;
  yesterdayGaps: { gap: ManualGap; propertyName: string }[];
  notes: string[];
}): string {
  const { day, assigneeNames, yesterdayGaps, notes } = opts;

  const riskItems = day.risks.map(
    (r) =>
      `<strong>${escapeHtml(r.level.toUpperCase())}</strong>: ${escapeHtml(r.unit)} (${escapeHtml(r.property)}), arrives ${escapeHtml(r.checkInTime)} — ${escapeHtml(r.reasons.join('; '))}`,
  );

  const cleaningByUnit = new Map(day.cleanings.map((c) => [`${c.property}::${c.unit}`, c]));
  const checkoutItems = day.checkOuts.map((c) => {
    const clean = cleaningByUnit.get(`${c.property}::${c.unit}`);
    const who = clean?.assigneeId ? assigneeNames.get(clean.assigneeId) ?? clean.assigneeId : undefined;
    const cleanPart = clean
      ? ` · ${escapeHtml(clean.issueKey)} (${escapeHtml(clean.ready ? 'Ready' : clean.status)}${who ? `, ${escapeHtml(who)}` : ', unassigned'})`
      : ' · cleaning not planned yet';
    return `${escapeHtml(c.unit)} (${escapeHtml(c.property)})${c.sameDayTurn ? ' [Same-day turn]' : ''}${cleanPart}`;
  });

  const checkInItems = day.checkIns.map(
    (c) =>
      `${escapeHtml(c.unit)} (${escapeHtml(c.property)}) · ${escapeHtml(c.guest)} (${c.guests} guest${c.guests === 1 ? '' : 's'})${c.sameDayTurn ? ' [Same-day turn]' : ''}`,
  );

  const issueItems = day.openIssues.map(
    (i) =>
      `<strong>${escapeHtml(i.key)}</strong>: ${escapeHtml(plainIssueTitle(i))} (${escapeHtml(i.status)}${i.assignee ? `, ${escapeHtml(i.assignee)}` : ', unassigned'})`,
  );

  const gapItems = yesterdayGaps.map(
    ({ gap, propertyName }) =>
      `${escapeHtml(gap.question)} (${escapeHtml(propertyName)}${gap.unit ? `, ${escapeHtml(gap.unit)}` : ''}, asked ${gap.count}x${gap.taskKey ? `, ${escapeHtml(gap.taskKey)}` : ''})`,
  );

  const parts = [
    `<p>${escapeHtml(day.dateLabel)}: ${day.totals.checkOuts} check-outs, ${day.totals.checkIns} check-ins, ${day.totals.occupiedTonight} of ${day.totals.units} units occupied tonight.</p>`,
    `<h2>At risk</h2>`,
    listHtml(riskItems, 'No arrivals at risk.'),
    `<h2>Check-outs and cleanings</h2>`,
    listHtml(checkoutItems, 'No check-outs scheduled.'),
    `<h2>Check-ins</h2>`,
    listHtml(checkInItems, 'No check-ins scheduled.'),
    `<h2>Open guest issues</h2>`,
    listHtml(issueItems, 'No open guest issues.'),
    `<h2>Manual gaps asked yesterday</h2>`,
    listHtml(gapItems, 'None asked yesterday.'),
  ];

  const allNotes = [...notes, ...day.warnings];
  if (allNotes.length) {
    parts.push(`<h2>Notes</h2>`, listHtml(allNotes.map(escapeHtml), ''));
  }

  return parts.join('');
}

export async function runMorningRoutine(
  date: string,
  actor: ActivityActor = 'schedule',
  opts: { asApp?: boolean } = {},
): Promise<ActionResult> {
  const asAppMode = Boolean(opts.asApp);
  const settings = await getSettings();
  if (!settings.projectKey) {
    return { ok: false, message: 'No Jira project is set for Host Desk. An admin can pick one in Host Desk > Setup.' };
  }

  const notes: string[] = [];
  let planned = 0;

  if (settings.autoPlanCleanings !== false) {
    try {
      const planRes = await planTurnoversCore({ date }, actor, { asApp: asAppMode });
      if (planRes.ok && Array.isArray(planRes.created)) {
        planned = planRes.created.length;
      } else if (!planRes.ok) {
        notes.push(`Cleaning planner skipped: ${planRes.message}`);
      }
    } catch (e) {
      notes.push(`Cleaning planner failed (${String(e).slice(0, 120)}).`);
    }
  }

  const day = await buildDay(date, settings, undefined, { asApp: asAppMode });
  const highRisks = day.risks.filter((r) => r.level === 'high' && r.issueKeys.length > 0);

  for (const risk of highRisks) {
    for (const issueKey of risk.issueKeys) {
      try {
        await addComment(issueKey, `Guest arrives at ${risk.checkInTime} today in this unit.`, asAppMode);
      } catch (e) {
        notes.push(`Could not comment on ${issueKey}: ${String(e).slice(0, 120)}.`);
      }
    }
  }

  let briefUrl: string | undefined;
  let briefPageId: string | undefined;

  try {
    const spaceId = settings.spaceId || (settings.spaceKey ? await spaceIdForKey(settings.spaceKey, asAppMode) : undefined);
    if (spaceId) {
      let parent = await findPageByTitle(spaceId, 'Daily briefs', asAppMode);
      if (!parent) {
        parent = await createPage({
          spaceId,
          title: 'Daily briefs',
          storage: '<p>Daily operational briefs published by Host Desk.</p>',
          labels: ['host-desk', 'daily-brief'],
          asApp: asAppMode,
        });
      }

      const yesterday = addDays(date, -1);
      const [allGaps, props, assigneeNames] = await Promise.all([
        listGaps(),
        listProperties(),
        resolveAssigneeNames(day, asAppMode),
      ]);
      const propNames = new Map(props.map((p) => [p.id, p.name]));
      const yesterdayGaps = allGaps
        .filter((g) => g.status !== 'answered' && g.lastAt.slice(0, 10) === yesterday)
        .map((gap) => ({ gap, propertyName: gap.propertyId ? propNames.get(gap.propertyId) ?? gap.propertyId : 'Unassigned property' }));

      const storage = buildBriefStorage({ day, assigneeNames, yesterdayGaps, notes });
      const title = `Daily brief, ${prettyDate(date)}`;
      const existing = await findPageByTitle(spaceId, title, asAppMode);
      if (existing) {
        const updated = await updatePage({
          pageId: existing.id,
          title,
          storage,
          message: 'Updated daily brief via Host Desk',
          asApp: asAppMode,
        });
        briefUrl = updated.url;
        briefPageId = updated.id;
      } else {
        const created = await createPage({
          spaceId,
          title,
          storage,
          parentId: parent.id,
          labels: ['host-desk', 'daily-brief'],
          asApp: asAppMode,
        });
        briefUrl = created.url;
        briefPageId = created.id;
      }
    } else {
      notes.push('No Confluence space is set, so the daily brief page was skipped.');
    }
  } catch (e) {
    notes.push(`Daily brief Confluence page failed: ${String(e).slice(0, 140)}.`);
  }

  await saveRoutine(date, {
    at: new Date().toISOString(),
    briefUrl,
    briefPageId,
    planned,
    highRisk: highRisks.length,
  });

  await logActivity({
    actor,
    kind: 'morning-routine',
    text:
      `Morning routine for ${prettyDate(date)}: planned ${planned} cleaning(s), ${highRisks.length} high-risk arrival(s)` +
      (briefUrl ? ', published daily brief.' : '.'),
    url: briefUrl,
  });

  return {
    ok: true,
    date,
    planned,
    highRisk: highRisks.length,
    briefUrl,
    notes,
    message:
      `Morning routine done for ${prettyDate(date)}: ${planned} cleaning task(s) created, ${highRisks.length} high-risk arrival(s)` +
      (briefUrl ? ', daily brief ready.' : '.') +
      (notes.length ? ` Notes: ${notes.join(' ')}` : ''),
  };
}

/** Hourly scheduledTrigger entry point. Runs asApp with no user context. */
export async function morningRoutine(): Promise<void> {
  // Urgent escalation runs every hour, independent of the morning routine toggle and hour.
  try {
    const r = await escalateStalledCore({ actor: 'schedule', asApp: true });
    if ((r.escalated as string[]).length) console.log(`escalation: ${r.message}`);
  } catch (e) {
    console.warn('escalation failed', String(e).slice(0, 200));
  }
  try {
    const settings = await getSettings();
    if (settings.morningRoutine === false) return;

    const tz = settings.timezone || DEFAULT_TZ;
    const date = todayIn(tz);
    const localHour = Math.floor(nowMinutesIn(tz) / 60);
    const targetHour = Number.isFinite(settings.morningHour) ? Number(settings.morningHour) : 7;
    if (localHour < targetHour) return;

    // KVS lock before doing work handles duplicate or overlapping hourly triggers.
    if (await getRoutine(date)) return;
    await saveRoutine(date, { at: new Date().toISOString() });

    await runMorningRoutine(date, 'schedule', { asApp: true });
  } catch (e) {
    console.warn('morningRoutine failed', e);
  }
}
