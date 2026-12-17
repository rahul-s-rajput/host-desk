// Resolver for the Today screen (jira:globalPage). The frontend calls these
// with invoke('<name>', payload) from @forge/bridge.

import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import {
  allBookings,
  clearSampleData,
  getSettings,
  listGaps,
  listProperties,
  markReady as storeMarkReady,
  readyOn,
  sampleLoadedAt,
  saveSettings,
  turnoverByIssueKey,
} from '../lib/store';
import {
  createHostDeskProject,
  currentUser,
  getIssue,
  listProjects,
  pickIssueType,
  recentUnitIssues,
} from '../lib/jira';
import { createHostDeskSpace, listSpaces, spaceIdForKey } from '../lib/confluence';
import { myTeams, peopleFor, teamMemberNames, teamsForProject, type TeamSummary } from '../lib/teams';
import { buildDay, buildWeek } from '../lib/day';
import { formatTime12, localStamp, resolveDate, todayIn } from '../lib/dates';
import { listActivity, logActivity } from '../lib/activity';
import { arrivalRisks } from '../lib/risk';
import { loadSampleRentals } from '../sample/load';
import { findAnswerCore } from '../actions/findAnswer';
import { planTurnoversCore } from '../actions/planTurnovers';
import { moveGuestCore } from '../actions/moveGuest';
import { addToManualCore } from '../actions/addToManual';
import { requestManualAnswerCore } from '../actions/requestManualAnswer';
import { runMorningRoutine } from '../schedule/morningRoutine';
import { escalateStalledCore } from '../schedule/escalate';
import { runPrivacyReport } from '../schedule/privacyReport';
import type { Settings } from '../lib/types';

const resolver = new Resolver();

const wrap =
  <T>(fn: (payload: any, context: any) => Promise<T>) =>
  async ({ payload, context }: { payload: any; context: any }) => {
    try {
      return { ok: true, data: await fn(payload ?? {}, context ?? {}) };
    } catch (e) {
      console.error(e);
      return { ok: false, error: String(e).slice(0, 400) };
    }
  };

resolver.define(
  'getDay',
  wrap(async ({ date, property }) => {
    const settings = await getSettings();
    return buildDay(resolveDate(date, settings.timezone, 0), settings, property);
  }),
);

resolver.define(
  'getWeek',
  wrap(async ({ date, property }) => {
    const settings = await getSettings();
    return buildWeek(resolveDate(date, settings.timezone, 0), settings, property);
  }),
);

resolver.define(
  'getSetup',
  wrap(async (_payload, context) => {
    const settings = await getSettings();
    const cloudId = String(context?.cloudId ?? '').trim() || undefined;
    const [projects, spaces, me] = await Promise.all([
      listProjects().catch(() => []),
      listSpaces().catch(() => []),
      currentUser().catch(() => undefined),
    ]);
    const [projTeams, userTeams] = await Promise.all([
      settings.projectKey ? teamsForProject(settings.projectKey, cloudId) : Promise.resolve([] as TeamSummary[]),
      me ? myTeams(me.accountId) : Promise.resolve([] as TeamSummary[]),
    ]);
    const seen = new Set<string>();
    const teams: TeamSummary[] = [];
    for (const t of [...projTeams, ...userTeams]) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      teams.push(t);
    }
    const [cleaningNames, repairsNames] = await Promise.all([
      settings.cleaningTeamId ? teamMemberNames(settings.cleaningTeamId) : Promise.resolve([]),
      settings.repairsTeamId ? teamMemberNames(settings.repairsTeamId) : Promise.resolve([]),
    ]);
    const props = await listProperties();
    return {
      settings,
      projects,
      spaces,
      teams,
      memberNames: { cleaning: cleaningNames, repairs: repairsNames },
      sampleLoadedAt: await sampleLoadedAt(),
      properties: props.map((p) => ({ name: p.name, units: p.units.length, manualPageUrl: p.manualPageUrl })),
      today: todayIn(settings.timezone),
    };
  }),
);

resolver.define(
  'saveSetup',
  wrap(async (patch: Partial<Settings>) => {
    const next: Partial<Settings> = { ...patch };
    if (patch.projectKey) next.issueTypeName = await pickIssueType(patch.projectKey);
    if (patch.spaceKey) next.spaceId = await spaceIdForKey(patch.spaceKey);
    const saved = await saveSettings(next);
    await Promise.all([
      peopleFor('cleaning', saved).catch(() => undefined),
      peopleFor('repairs', saved).catch(() => undefined),
    ]);
    return saved;
  }),
);

resolver.define(
  'getTeamMembers',
  wrap(async ({ teamId }) => teamMemberNames(String(teamId ?? ''))),
);

resolver.define(
  'qsProject',
  wrap(async ({ projectKey }) => {
    const settings = await getSettings();
    const chosen = settings.projectKey || (projectKey ? String(projectKey) : '');
    if (chosen) {
      const issueTypeName = await pickIssueType(chosen);
      await saveSettings({ projectKey: chosen, issueTypeName });
      return { key: chosen, detail: `Using Jira project ${chosen}.` };
    }
    const me = await currentUser();
    const created = await createHostDeskProject(me.accountId);
    const issueTypeName = await pickIssueType(created.key);
    await saveSettings({ projectKey: created.key, issueTypeName });
    return { key: created.key, detail: `Created Jira project ${created.name} (${created.key}).` };
  }),
);

resolver.define(
  'qsSpace',
  wrap(async ({ spaceKey }) => {
    const settings = await getSettings();
    const chosen = settings.spaceKey || (spaceKey ? String(spaceKey) : '');
    if (chosen) {
      const spaceId = settings.spaceId || (await spaceIdForKey(chosen));
      await saveSettings({ spaceKey: chosen, spaceId });
      return { key: chosen, detail: `Using Confluence space ${chosen}.` };
    }
    const created = await createHostDeskSpace();
    await saveSettings({ spaceKey: created.key, spaceId: created.id });
    return { key: created.key, detail: `Created Confluence space ${created.name} (${created.key}).` };
  }),
);

resolver.define(
  'qsTeams',
  wrap(async (_payload, context) => {
    const settings = await getSettings();
    const cloudId = String(context?.cloudId ?? '').trim() || undefined;
    const me = await currentUser().catch(() => undefined);
    const [projTeams, userTeams] = await Promise.all([
      settings.projectKey ? teamsForProject(settings.projectKey, cloudId) : Promise.resolve([] as TeamSummary[]),
      me ? myTeams(me.accountId) : Promise.resolve([] as TeamSummary[]),
    ]);
    const seen = new Set<string>();
    const teams: TeamSummary[] = [];
    for (const t of [...projTeams, ...userTeams]) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      teams.push(t);
    }

    if (teams.length) {
      const cleanTeam = teams[0];
      const repairTeam = teams[1] ?? teams[0];
      const cleaningTeamId = settings.cleaningTeamId || cleanTeam.id;
      const repairsTeamId = settings.repairsTeamId || repairTeam.id;
      const saved = await saveSettings({ cleaningTeamId, repairsTeamId });
      await Promise.all([
        peopleFor('cleaning', saved).catch(() => undefined),
        peopleFor('repairs', saved).catch(() => undefined),
      ]);
      return {
        detail: `Teams: ${cleanTeam.name} (cleaning), ${repairTeam.name} (repairs).`,
      };
    }

    if (me) {
      const cleaners = settings.cleaners.length ? settings.cleaners : [me.accountId];
      const fixers = settings.fixers.length ? settings.fixers : [me.accountId];
      await saveSettings({ cleaners, fixers });
      return {
        detail: `No Teamwork Graph teams found; set ${me.displayName ?? 'you'} as fallback for cleaning and repairs.`,
      };
    }
    return { detail: 'No teams found; pick people manually in Setup if needed.' };
  }),
);

resolver.define('loadSample', wrap(async () => loadSampleRentals()));

resolver.define('resetSample', wrap(async () => clearSampleData()));

resolver.define(
  'planTurnovers',
  wrap(async ({ date }) => planTurnoversCore({ date: date ?? 'tomorrow' }, 'screen')),
);

resolver.define(
  'runMorningRoutine',
  wrap(async () => {
    const settings = await getSettings();
    const today = todayIn(settings.timezone);
    return runMorningRoutine(today, 'screen', { asApp: false });
  }),
);

resolver.define(
  'moveGuest',
  wrap(async (payload) => moveGuestCore(payload, 'screen')),
);

resolver.define('runEscalations', wrap(async () => escalateStalledCore({ actor: 'screen', asApp: false })));

resolver.define(
  'getActivity',
  wrap(async () => {
    const settings = await getSettings();
    // Show times in the host's time zone, not UTC.
    return (await listActivity(40)).map((a) => ({ ...a, local: localStamp(a.at, settings.timezone) }));
  }),
);

resolver.define(
  'getManualGaps',
  wrap(async () => {
    const [gaps, props] = await Promise.all([listGaps(), listProperties()]);
    const propNames = new Map(props.map((p) => [p.id, p.name]));
    return {
      gaps: gaps
        .filter((g) => g.status !== 'answered')
        .map((g) => ({
          ...g,
          propertyName: g.propertyId ? propNames.get(g.propertyId) ?? g.propertyId : 'Needs property',
        })),
      properties: props.map((p) => ({ id: p.id, name: p.name })),
    };
  }),
);

resolver.define(
  'addToManual',
  wrap(async (payload) => addToManualCore(payload, 'screen')),
);

resolver.define(
  'requestManualAnswer',
  wrap(async (payload, context) => {
    const cloudId = String(context?.cloudId ?? '').trim() || undefined;
    return requestManualAnswerCore(payload, 'screen', cloudId);
  }),
);

resolver.define(
  'getIssueContext',
  wrap(async (payload, context) => {
    const issueKey = String(payload?.issueKey ?? context?.extension?.issue?.key ?? '').trim();
    if (!issueKey) return { relevant: false };

    const issue = await getIssue(issueKey);
    if (!issue.labels.includes('host-desk')) return { relevant: false };

    const unitLabel = issue.labels.find((l) => l.startsWith('unit-'));
    const unitId = unitLabel ? unitLabel.slice('unit-'.length) : undefined;
    const props = await listProperties();
    let unitMatch: { id: string; name: string } | undefined;
    let propMatch: (typeof props)[number] | undefined;
    if (unitId) {
      for (const p of props) {
        const u = p.units.find((x) => x.id === unitId);
        if (u) {
          unitMatch = u;
          propMatch = p;
          break;
        }
      }
    }
    if (!unitMatch || !propMatch) return { relevant: false };

    const settings = await getSettings();
    const today = todayIn(settings.timezone);
    const bookings = await allBookings();
    const currentStay = bookings
      .filter((b) => b.unitId === unitMatch.id && b.checkIn <= today && b.checkOut >= today)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];
    const nextBooking = bookings
      .filter((b) => b.unitId === unitMatch.id && b.checkIn >= today)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))[0];

    let nextRisk: { level: string; reasons: string[]; suggestion: string } | undefined;
    if (nextBooking) {
      const risks = await arrivalRisks(nextBooking.checkIn, settings, { props: [propMatch], bookings });
      const found = risks.find((r) => r.unitId === unitMatch.id);
      if (found) nextRisk = { level: found.level, reasons: found.reasons, suggestion: found.suggestion };
    }

    const cleanSummary = issue.summary.replace(/^\[[^\]]+\]\s*/, '').trim() || issue.summary;
    const ans = await findAnswerCore({
      question: cleanSummary,
      unit: unitMatch.name,
      property: propMatch.name,
    });
    const rawPassages: any[] = Array.isArray(ans.passages) ? ans.passages : [];
    const matchingOnly = rawPassages.filter((p) => !/^(overview|about this property)$/i.test(String(p.heading ?? '').trim()));
    const passages = (matchingOnly.length ? matchingOnly : rawPassages)
      .slice(0, 1)
      .map((p: any) => ({
        heading: p.heading,
        text: String(p.text ?? '')
          .split('\n')
          .filter((line) => !/^(units|overview)\s*:/i.test(line.trim()))
          .join('\n')
          .trim(),
        url: p.url,
      }))
      .filter((p) => p.text.length > 0);

    const recentIssues = await recentUnitIssues(settings.projectKey, unitMatch.id, issueKey).catch(() => []);

    const isTurnover = issue.labels.includes('turnover');
    let turnoverDate: string | undefined;
    let isReady = false;
    if (isTurnover) {
      const rec = await turnoverByIssueKey(issueKey);
      turnoverDate = rec?.date ?? today;
      const ready = await readyOn(turnoverDate);
      isReady = Boolean(ready[unitMatch.id]);
    }

    return {
      relevant: true,
      issueKey,
      summary: issue.summary,
      status: issue.status,
      unitId: unitMatch.id,
      unit: unitMatch.name,
      property: propMatch.name,
      checkInTime: formatTime12(propMatch.checkInTime),
      currentStay: currentStay
        ? {
            guest: currentStay.guest,
            checkIn: currentStay.checkIn,
            checkOut: currentStay.checkOut,
            checksOutToday: currentStay.checkOut === today,
          }
        : null,
      nextArrival: nextBooking
        ? {
            guest: nextBooking.guest,
            checkIn: nextBooking.checkIn,
            checkInTime: formatTime12(propMatch.checkInTime),
            risk: nextRisk ?? null,
          }
        : null,
      passages,
      recentIssues,
      isTurnover,
      turnoverDate,
      isReady,
    };
  }),
);

resolver.define(
  'markReady',
  wrap(async ({ date, unitId, issueKey, unitName }) => {
    const settings = await getSettings();
    const targetDate = resolveDate(date, settings.timezone, 0);
    await storeMarkReady(targetDate, String(unitId), { issueKey: issueKey ? String(issueKey) : undefined });
    await logActivity({
      actor: 'screen',
      kind: 'unit-ready',
      text: `${unitName || unitId} marked ready${issueKey ? ` (${issueKey})` : ''}.`,
      issueKey: issueKey ? String(issueKey) : undefined,
      unitId: String(unitId),
    });
    return { ok: true };
  }),
);

// Day 1 check: can this install reach Jira, Confluence and Teamwork Graph?
// Run it right after the first install. See NOTES.md, risk 1.
resolver.define(
  'checkConnections',
  wrap(async () => {
    const settings = await getSettings();
    const results: { check: string; ok: boolean; detail: string }[] = [];
    const run = async (check: string, fn: () => Promise<string>) => {
      try {
        results.push({ check, ok: true, detail: await fn() });
      } catch (e) {
        results.push({ check, ok: false, detail: String(e).slice(0, 200) });
      }
    };
    await run('Jira as user', async () => {
      const r = await api.asUser().requestJira(route`/rest/api/3/myself`);
      if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
      return 'ok';
    });
    await run('Confluence as user (v2 spaces)', async () => {
      const r = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=1`);
      if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
      return 'ok';
    });
    await run('Confluence as app (v2 spaces)', async () => {
      const r = await api.asApp().requestConfluence(route`/wiki/api/v2/spaces?limit=1`);
      if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
      return 'ok';
    });
    await run('Confluence CQL search as user', async () => {
      const r = await api.asUser().requestConfluence(route`/wiki/rest/api/search?cql=${'type = page'}&limit=1`);
      if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
      return 'ok';
    });
    for (const role of ['cleaning', 'repairs'] as const) {
      await run(`Team for ${role}`, async () => {
        const t = await peopleFor(role, settings);
        if (t.source === 'none') throw new Error(t.error ?? 'No team id and no people picked in Setup.');
        if (t.source === 'teamwork-graph' || t.source === 'teamwork-graph-cache') {
          return `${t.members.length} people from Teamwork Graph (cached ${t.cachedAt ?? 'now'})${t.error ? ` (${t.error})` : ''}`;
        }
        return `${t.members.length} people from setup${t.error ? ` (${t.error})` : ''}`;
      });
    }
    await run('Privacy report (account ids)', async () => {
      const r = await runPrivacyReport();
      return `${r.reported} account id(s) reported to Atlassian, ${r.closed} closed and erased.`;
    });
    return results;
  }),
);

export const uiResolver = resolver.getDefinitions();
