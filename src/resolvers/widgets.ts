// Read-only resolver for the Jira dashboard gadget and the Confluence unit
// status macro. Kept apart from ui.ts so these modules can never call the
// handlers that change data (Setup, sample load, moves, escalation).
//
// The macro is visible to anyone who can view the house manual page, so it
// returns unit states only: no guest names, booking details or issue text.

import Resolver from '@forge/resolver';
import { getAppContext } from '@forge/api';
import { boardCounts } from '../lib/board';
import { resolveDate } from '../lib/dates';
import { buildDay } from '../lib/day';
import { siteUrl } from '../lib/jira';
import { getSettings, listProperties } from '../lib/store';

const resolver = new Resolver();

const wrap =
  <T>(fn: (context: any) => Promise<T>) =>
  async ({ context }: { context: any }) => {
    try {
      return { ok: true, data: await fn(context ?? {}) };
    } catch (e) {
      console.error(e);
      return { ok: false, error: String(e).slice(0, 300) };
    }
  };

/** Link to the Today screen. Global page URLs are /jira/apps/{appId}/{envId} (jira:globalPage docs). */
async function todayUrl(): Promise<string | undefined> {
  try {
    const ctx = getAppContext();
    return `${await siteUrl()}/jira/apps/${ctx.appAri.appId}/${ctx.environmentAri.environmentId}`;
  } catch {
    return undefined;
  }
}

// Jira dashboard gadget: a small "Host Desk today" card for Jira users.
resolver.define(
  'getGadget',
  wrap(async () => {
    const settings = await getSettings();
    const day = await buildDay(resolveDate('today', settings.timezone, 0), settings);
    return {
      needsSetup: day.needsSetup,
      dateLabel: day.dateLabel,
      totals: day.totals,
      counts: boardCounts(day.board),
      risks: day.risks.map((r) => ({ unit: r.unit, property: r.property, level: r.level })),
      escalated: day.escalated.map((i) => ({ key: i.key })),
      urgent: day.openIssues.filter((i) => i.labels.includes('urgency-urgent')).length,
      openIssues: day.openIssues.length,
    };
  }),
);

// Confluence macro: unit states for the property whose house manual page it sits on.
resolver.define(
  'getUnitStatus',
  wrap(async (context) => {
    const pageId = String(context?.extension?.content?.id ?? '');
    const props = await listProperties();
    const prop = pageId ? props.find((p) => p.manualPageId === pageId) : undefined;
    if (!prop) return { notManual: true };
    const settings = await getSettings();
    const day = await buildDay(resolveDate('today', settings.timezone, 0), settings, prop.name);
    return {
      property: prop.name,
      dateLabel: day.dateLabel,
      board: day.board.map((t) => ({
        unitId: t.unitId,
        unit: t.unit,
        property: t.property,
        state: t.state,
        issues: t.issues.map((i) => ({ urgent: i.urgent, escalated: i.escalated })),
      })),
      counts: boardCounts(day.board),
      todayUrl: await todayUrl(),
    };
  }),
);

export const widgetResolver = resolver.getDefinitions();
