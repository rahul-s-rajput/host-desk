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
  isJiraAdmin,
} from '../lib/jira';
import { createHostDeskSpace, listSpaces, spaceIdForKey } from '../lib/confluence';
import { myTeams, peopleFor, teamMemberNames, teamShortId, teamsForProject, type TeamSummary } from '../lib/teams';
import { teamCheckMessage } from '../lib/teamMessage';
import { pickTeams } from '../lib/teamPick';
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

/**
 * Same as wrap, but only for Jira admins. Used for everything that changes
 * app-wide settings or creates/deletes data in bulk (Setup, Quick start,
 * sample load and reset). Other users can still use the Today screen.
 */
const adminWrap =
  <T>(fn: (payload: any, context: any) => Promise<T>) =>
  wrap(async (payload: any, context: any) => {
    if (!(await isJiraAdmin())) {
      throw new Error('Only a Jira admin can change Host Desk setup or sample data. Ask your Jira admin to do this');
    }
    return fn(payload, context);
  });

const SETTING_FIELDS = [
  'projectKey',
  'spaceKey',
  'cleaningTeamId',
  'repairsTeamId',
  'cleaners',
  'fixers',
  'timezone',
  'morningRoutine',
  'morningHour',
  'autoPlanCleanings',
  'escalateAfterHours',
] as const;

/** Keeps only known settings fields with sane values. */
function cleanSettingsPatch(patch: any): Partial<Settings> {
  const out: Record<string, unknown> = {};
  for (const k of SETTING_FIELDS) if (patch && k in patch) out[k] = patch[k];
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 200) : undefined);
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 50) : undefined);
  const clean: Partial<Settings> = {};
  if ('projectKey' in out) clean.projectKey = str(out.projectKey);
  if ('spaceKey' in out) clean.spaceKey = str(out.spaceKey);
  if ('cleaningTeamId' in out) clean.cleaningTeamId = str(out.cleaningTeamId);
  if ('repairsTeamId' in out) clean.repairsTeamId = str(out.repairsTeamId);
  if ('cleaners' in out) clean.cleaners = ids(out.cleaners) ?? [];
  if ('fixers' in out) clean.fixers = ids(out.fixers) ?? [];
  if ('timezone' in out) {
    const tz = str(out.timezone);
    try {
      if (tz) new Intl.DateTimeFormat('en', { timeZone: tz });
      if (tz) clean.timezone = tz;
    } catch {
      /* invalid IANA zone: keep the current one */
    }
  }
  if ('morningRoutine' in out) clean.morningRoutine = Boolean(out.morningRoutine);
  if ('autoPlanCleanings' in out) clean.autoPlanCleanings = Boolean(out.autoPlanCleanings);
  const hour = Number(out.morningHour);
  if ('morningHour' in out && Number.isInteger(hour) && hour >= 0 && hour <= 23) clean.morningHour = hour;
  const esc = Number(out.escalateAfterHours);
  if ('escalateAfterHours' in out && Number.isFinite(esc) && esc >= 1 && esc <= 24) clean.escalateAfterHours = esc;
  return clean;
}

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
  adminWrap(async (rawPatch: unknown) => {
    const patch = cleanSettingsPatch(rawPatch);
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
  adminWrap(async ({ projectKey }) => {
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
  adminWrap(async ({ spaceKey }) => {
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
  adminWrap(async (_payload, context) => {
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

    const picked = pickTeams(teams, {
      cleaningTeamId: settings.cleaningTeamId && teamShortId(settings.cleaningTeamId),
      repairsTeamId: settings.repairsTeamId && teamShortId(settings.repairsTeamId),
    });
    if (picked) {
      const { cleaning: cleanTeam, repairs: repairTeam } = picked;
      // A saved team missing from the lookup (no graph access to it) is kept as it is.
      const known = (id?: string) => Boolean(id && teams.some((t) => t.id === teamShortId(id)));
      const keepCleaning = settings.cleaningTeamId && !known(settings.cleaningTeamId);
      const keepRepairs = settings.repairsTeamId && !known(settings.repairsTeamId);
      const cleaningTeamId = keepCleaning ? settings.cleaningTeamId : cleanTeam.id;
      const repairsTeamId = keepRepairs ? settings.repairsTeamId : repairTeam.id;
      const saved = await saveSettings({ cleaningTeamId, repairsTeamId });
      await Promise.all([
        peopleFor('cleaning', saved).catch(() => undefined),
        peopleFor('repairs', saved).catch(() => undefined),
      ]);
      return {
        detail: `Teams: ${keepCleaning ? 'your saved team' : cleanTeam.name} (cleaning), ${keepRepairs ? 'your saved team' : repairTeam.name} (repairs).`,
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

resolver.define('loadSample', adminWrap(async () => loadSampleRentals()));

resolver.define('resetSample', adminWrap(async () => clearSampleData()));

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
      recordGaps: false, // opening the panel is not a guest question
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
// Run it right after the first install: a Jira-required app may get 401 from Confluence.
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
    await run('Jira as app (triggers and schedules)', async () => {
      if (!settings.projectKey) return 'No project set yet.';
      const jql = `project = "${settings.projectKey}"`;
      const r = await api
        .asApp()
        .requestJira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=1&fields=summary`, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`Jira ${r.status}: ${(await r.text()).slice(0, 150)}`);
      const d: any = await r.json();
      return `Host Desk can read ${settings.projectKey} as the app (${(d?.issues ?? []).length ? 'work items visible' : 'no work items visible yet'}).`;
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
        return teamCheckMessage(t, settings.timezone || 'Asia/Kolkata');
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
