// today-summary: the day in plain words, plus the structured lists.

import { getSettings } from '../lib/store';
import { buildDay } from '../lib/day';
import { displayName, type OpenIssue } from '../lib/jira';
import { resolveDate } from '../lib/dates';
import { boardCounts } from '../lib/board';

interface Input {
  date?: string;
  property?: string;
}

export async function todaySummary(payload: Input & Record<string, unknown>) {
  console.time('action:today-summary');
  try {
    const settings = await getSettings();
    const date = resolveDate(payload.date, settings.timezone, 0);
    const day = await buildDay(date, settings, payload.property);
    // The full unit board is for screens. Agents and MCP clients get counts, which keeps the reply small.
    const { board, summary, ...rest } = day;
    // Always say who has it. A missing assignee reads as "unknown" to a model, which then guesses.
    const withAssignee = (list: OpenIssue[]) => list.map((i) => ({ ...i, assignee: i.assignee ?? 'Unassigned' }));
    const ids = [...new Set(rest.cleanings.map((c) => c.assigneeId).filter((id): id is string => Boolean(id)))];
    const names = new Map(await Promise.all(ids.map(async (id) => [id, await displayName(id)] as const)));
    return {
      ok: true,
      message: summary,
      ...rest,
      openIssues: withAssignee(rest.openIssues),
      escalated: withAssignee(rest.escalated),
      cleanings: rest.cleanings.map((c) => ({
        ...c,
        // An id whose name cannot be read is not the same as nobody.
        assignee: c.assigneeId ? names.get(c.assigneeId) ?? 'Name not available' : 'Unassigned',
      })),
      unitCounts: boardCounts(board),
    };
  } catch (e) {
    console.error('today-summary failed', e);
    return {
      ok: false,
      message: `Host Desk could not build the summary: ${String(e).slice(0, 200)}. Check Host Desk > Setup and try again.`,
    };
  } finally {
    console.timeEnd('action:today-summary');
  }
}
