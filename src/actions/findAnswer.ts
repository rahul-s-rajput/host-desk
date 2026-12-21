// find-answer: search the house manual for a guest question.
// Returns passages only. The Rovo agent (or the MCP client's model) writes the reply.

import { getSettings, listProperties, matchProperty, matchUnits, getManualText, recordGap } from '../lib/store';
import { searchManualPages, getPage } from '../lib/confluence';
import { rankPassages, sectionsFromStorage, sectionsFromMarkdown, keywords } from '../lib/text';
import type { ActionResult, Property } from '../lib/types';

interface Input {
  question?: string;
  unit?: string;
  property?: string;
  // Off for lookups nobody asked, such as the issue panel reading the manual for an issue title:
  // only a real question should count as a manual gap.
  recordGaps?: boolean;
}

interface FoundPassage {
  property: string;
  heading: string;
  text: string;
  source: string; // page title or "stored copy"
  url?: string;
  score: number;
  directHits: number;
  directTotal: number;
}

export async function findAnswerCore(input: Input): Promise<ActionResult> {
  const question = String(input.question ?? '').trim();
  if (!question) return { ok: false, message: 'Ask a question, for example "How do I reset the geyser in Room 2?"' };

  const settings = await getSettings();
  const props = await listProperties();
  if (!props.length) {
    return { ok: false, message: 'Host Desk has no properties yet. An admin can open Host Desk > Setup and press "Load sample rentals".' };
  }

  // Work out the unit and property from the inputs, or from the question itself.
  let unitName: string | undefined;
  let property: Property | undefined = matchProperty(props, input.property);
  if (input.unit) {
    const units = matchUnits(props, input.unit, input.property);
    if (units.length > 1) {
      return {
        ok: false,
        needsClarification: true,
        message: `"${input.unit}" matches more than one unit: ${units.map((u) => `${u.name} at ${u.property.name}`).join(', ')}. Ask which one.`,
      };
    }
    if (units[0]) {
      unitName = units[0].name;
      property = units[0].property;
    }
  }
  if (!property) {
    const inQuestion = matchUnits(props, question);
    if (inQuestion.length === 1) {
      unitName = inQuestion[0].name;
      property = inQuestion[0].property;
    } else {
      property = props.find((p) => question.toLowerCase().includes(p.name.toLowerCase()));
    }
  }

  const scope = property ? [property] : props;
  const found: FoundPassage[] = [];
  let source: 'confluence' | 'stored-copy' = 'confluence';
  let confluenceError: string | undefined;

  // 1) Confluence pages labelled house-manual
  try {
    let pageIds: string[] = [];
    if (property?.manualPageId) pageIds = [property.manualPageId];
    else if (property) pageIds = await searchManualPages({ spaceKey: settings.spaceKey, propertyId: property.id });
    else {
      pageIds = await searchManualPages({ spaceKey: settings.spaceKey, text: keywords(question).slice(0, 4).join(' ') });
      if (!pageIds.length) pageIds = scope.map((p) => p.manualPageId).filter(Boolean) as string[];
    }
    const pages = await Promise.all(pageIds.slice(0, 3).map((id) => getPage(id)));
    for (const page of pages) {
      const owner = scope.find((p) => p.manualPageId === page.id);
      for (const p of rankPassages(sectionsFromStorage(page.storage), question, unitName, 3, owner?.name ?? property?.name)) {
        found.push({ ...p, property: owner?.name ?? page.title.replace(/^House manual:\s*/, ''), source: page.title, url: page.url });
      }
    }
  } catch (e) {
    confluenceError = String(e).slice(0, 200);
    console.warn(`find-answer: Confluence failed, using stored copy. ${confluenceError}`);
  }

  // 2) Fallback: the copy saved in Forge storage when the sample was loaded
  if (!found.length) {
    source = 'stored-copy';
    for (const p of scope) {
      const md = await getManualText(p.id);
      if (!md) continue;
      for (const pass of rankPassages(sectionsFromMarkdown(md), question, unitName, 3, p.name)) {
        found.push({ ...pass, property: p.name, source: 'stored copy of the house manual', url: p.manualPageUrl });
      }
    }
  }

  found.sort((a, b) => b.score - a.score);
  const top = found.slice(0, 3);

  const record = input.recordGaps !== false;

  if (!top.length) {
    const gap = record ? await recordGap(question, property?.id, unitName).catch(() => undefined) : undefined;
    return {
      ok: true,
      found: false,
      gapId: gap?.id,
      property: property?.name,
      unit: unitName,
      message:
        'Nothing in the house manual matches this question. Tell the user the manual does not cover it, do not guess, ' +
        'and offer either to add their answer to the house manual page or to ask the manual owner.',
    };
  }

  const partialMatch = top[0].directTotal >= 2 && top[0].directHits < top[0].directTotal;
  const gap = partialMatch && record ? await recordGap(question, property?.id, unitName).catch(() => undefined) : undefined;

  return {
    ok: true,
    found: true,
    partialMatch,
    gapId: gap?.id,
    property: property?.name,
    unit: unitName,
    source,
    confluenceError,
    passages: top.map(({ score, directHits, directTotal, ...rest }) => rest),
    message: partialMatch
      ? 'The manual has a related passage, but it may not answer the full question (recorded as a manual gap). Only state what the passage actually says; if it does not answer the question, tell the user and offer to add their answer or ask the manual owner.'
      : `Found ${top.length} passage(s) in the house manual${property ? ` for ${property.name}` : ''}. ` +
        'Answer only from these passages, quote the steps, and link the page.',
  };
}

export async function findAnswer(payload: Input & Record<string, unknown>) {
  console.time('action:find-answer');
  try {
    return await findAnswerCore(payload);
  } catch (e) {
    console.error('find-answer failed', e);
    return {
      ok: false,
      message: `Host Desk could not search the house manual: ${String(e).slice(0, 200)}. Check the Confluence space in Host Desk > Setup.`,
    };
  } finally {
    console.timeEnd('action:find-answer');
  }
}
