// manual-gaps: lists unanswered house manual questions, most asked first.

import { listGaps, listProperties } from '../lib/store';
import type { ActionResult } from '../lib/types';

export async function manualGapsCore(): Promise<ActionResult> {
  const [gaps, props] = await Promise.all([listGaps(), listProperties()]);
  const propNames = new Map(props.map((p) => [p.id, p.name]));

  const items = gaps
    .filter((g) => g.status !== 'answered')
    .map((g) => ({
      ...g,
      propertyName: g.propertyId ? propNames.get(g.propertyId) ?? g.propertyId : 'Any property',
    }));

  if (!items.length) {
    return { ok: true, gaps: [], message: 'No open house manual gaps right now.' };
  }

  return {
    ok: true,
    gaps: items,
    message:
      `${items.length} open house manual gap(s): ` +
      items
        .slice(0, 5)
        .map(
          (g) =>
            `"${g.question}" (${g.propertyName}, asked ${g.count}x, ${g.status === 'asked' ? `asked owner${g.taskKey ? ` ${g.taskKey}` : ''}` : 'open'})`,
        )
        .join('; ') +
      '.',
  };
}

export async function manualGaps() {
  console.time('action:manual-gaps');
  try {
    return await manualGapsCore();
  } catch (e) {
    console.error('manual-gaps failed', e);
    return {
      ok: false,
      message: `Host Desk could not load manual gaps: ${String(e).slice(0, 200)}. Refresh the page and try again.`,
    };
  } finally {
    console.timeEnd('action:manual-gaps');
  }
}
