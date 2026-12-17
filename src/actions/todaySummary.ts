// today-summary: the day in plain words, plus the structured lists.

import { getSettings } from '../lib/store';
import { buildDay, plainIssueTitle } from '../lib/day';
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
    // Plain titles, so the agent never reads out the "[Unit · Property]" prefix.
    const plain = <T extends { summary: string }>(list: T[]) => list.map((i) => ({ ...i, summary: plainIssueTitle(i.summary) }));
    return {
      ok: true,
      message: summary,
      ...rest,
      openIssues: plain(rest.openIssues),
      escalated: plain(rest.escalated),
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
