// Confluence REST calls for house manual pages.
//
// Pages are created with the v2 API and labelled with the v1 label API.
// Search uses CQL through the v1 search API, because v2 has no CQL search.
//
// KNOWN RISK: one Codegeist 2026 builder got 401 "scope does not
// match" calling Confluence from a Jira-required app. That's why every caller
// here has a fallback to the KVS copy of the manual, and why Setup has a
// "Check connections" button.
//
// Docs:
//   https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/
//   https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-space/
//   https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-search/
//   https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content-labels/

import { randomUUID } from 'node:crypto';
import api, { getAppContext, route } from '@forge/api';
import { HostDeskError, siteUrl } from './jira';
import { inGroups } from './pool';

export const MANUAL_LABEL = 'house-manual';
export const propertyLabel = (propertyId: string) => `hd-${propertyId}`;

async function conf(path: ReturnType<typeof route>, init?: { method?: string; body?: string }, asAppMode = false) {
  // UNCONFIRMED: api.asApp().requestConfluence v2 page/space operations from a Jira-required app inside scheduled triggers.
  const client = asAppMode ? api.asApp() : api.asUser();
  const res = await client.requestConfluence(path, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new HostDeskError(`Confluence ${res.status}: ${text.slice(0, 300)}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function listSpaces(): Promise<{ id: string; key: string; name: string }[]> {
  const data = await conf(route`/wiki/api/v2/spaces?limit=100&status=current`);
  return (data?.results ?? [])
    .filter((s: any) => s.type !== 'personal')
    .map((s: any) => ({ id: String(s.id), key: s.key, name: s.name }));
}

export async function spaceIdForKey(key: string, asAppMode = false): Promise<string> {
  const data = await conf(route`/wiki/api/v2/spaces?keys=${key}`, undefined, asAppMode);
  const id = data?.results?.[0]?.id;
  if (!id) throw new HostDeskError(`Confluence space ${key} not found or not visible to you.`);
  return String(id);
}

/** Creates a Host Desk Confluence space for Quick start, trying keys HOSTDESK..HOSTDESK4. */
export async function createHostDeskSpace(): Promise<{ id: string; key: string; name: string }> {
  const candidates = ['HOSTDESK', 'HOSTDESK2', 'HOSTDESK3', 'HOSTDESK4'];
  let lastError = 'Could not create Confluence space.';
  for (const key of candidates) {
    const name = key === 'HOSTDESK' ? 'Host Desk' : `Host Desk ${key.slice('HOSTDESK'.length)}`;
    try {
      // UNCONFIRMED: POST /wiki/rest/api/space response may return numeric id directly or require spaceIdForKey lookup.
      const created = await conf(route`/wiki/rest/api/space`, {
        method: 'POST',
        body: JSON.stringify({ key, name }),
      });
      const id = created?.id ? String(created.id) : await spaceIdForKey(key);
      return { id, key: String(created?.key ?? key), name: String(created?.name ?? name) };
    } catch (e) {
      lastError = String(e);
    }
  }
  throw new HostDeskError(lastError);
}

export interface ManualPage {
  id: string;
  title: string;
  url: string;
  storage: string; // body in storage format (XHTML)
}

/** Finds a page with this exact title in the space. */
export async function findPageByTitle(
  spaceId: string,
  title: string,
  asAppMode = false,
): Promise<{ id: string; url: string } | undefined> {
  const data = await conf(route`/wiki/api/v2/spaces/${spaceId}/pages?title=${title}&limit=1`, undefined, asAppMode);
  const p = data?.results?.[0];
  if (!p) return undefined;
  return { id: String(p.id), url: await pageUrl(p, asAppMode) };
}

export async function createPage(opts: {
  spaceId: string;
  title: string;
  storage: string;
  parentId?: string;
  labels?: string[];
  asApp?: boolean;
}): Promise<{ id: string; url: string }> {
  const asAppMode = Boolean(opts.asApp);
  const body: Record<string, unknown> = {
    spaceId: opts.spaceId,
    status: 'current',
    title: opts.title,
    body: { representation: 'storage', value: opts.storage },
  };
  if (opts.parentId) body.parentId = opts.parentId;
  const page = await conf(route`/wiki/api/v2/pages`, { method: 'POST', body: JSON.stringify(body) }, asAppMode);
  const id = String(page.id);
  if (opts.labels?.length) await addLabels(id, opts.labels, asAppMode);
  return { id, url: await pageUrl(page, asAppMode) };
}

/** Replaces the body of an existing Confluence v2 page, incrementing its version. */
export async function updatePage(opts: {
  pageId: string;
  title?: string;
  storage: string;
  message?: string;
  asApp?: boolean;
}): Promise<{ id: string; url: string; version: number }> {
  const asAppMode = Boolean(opts.asApp);
  const current = await conf(route`/wiki/api/v2/pages/${opts.pageId}`, undefined, asAppMode);
  const title = opts.title ?? String(current?.title ?? 'Page');
  const currentVersion = Number(current?.version?.number ?? 1);
  const updated = await conf(
    route`/wiki/api/v2/pages/${opts.pageId}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        id: opts.pageId,
        status: 'current',
        title,
        body: { representation: 'storage', value: opts.storage },
        version: { number: currentVersion + 1, message: opts.message ?? 'Updated by Host Desk' },
      }),
    },
    asAppMode,
  );
  return {
    id: String(updated?.id ?? opts.pageId),
    url: await pageUrl(updated ?? current, asAppMode),
    version: Number(updated?.version?.number ?? currentVersion + 1),
  };
}

export async function addLabels(pageId: string, labels: string[], asAppMode = false): Promise<void> {
  await conf(
    route`/wiki/rest/api/content/${pageId}/label`,
    {
      method: 'POST',
      body: JSON.stringify(labels.map((name) => ({ prefix: 'global', name }))),
    },
    asAppMode,
  );
}

export async function getPage(pageId: string): Promise<ManualPage> {
  const p = await conf(route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
  return { id: String(p.id), title: p.title, url: await pageUrl(p), storage: p.body?.storage?.value ?? '' };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Appends a Q&A entry under "Answers added by the team" on a Confluence v2 page. */
export async function appendToManual(
  pageId: string,
  question: string,
  answer: string,
  addedByName: string,
  dateStr: string,
): Promise<{ id: string; url: string; version: number }> {
  const page = await conf(route`/wiki/api/v2/pages/${pageId}?body-format=storage`);
  const title = String(page?.title ?? 'House manual');
  const currentVersion = Number(page?.version?.number ?? 1);
  const currentBody = String(page?.body?.storage?.value ?? '');

  const entry =
    `<h3>${escapeHtml(question.trim())}</h3>` +
    `<p>${escapeHtml(answer.trim())}</p>` +
    `<p><em>Added by Host Desk on ${escapeHtml(dateStr)}, confirmed by ${escapeHtml(addedByName)}.</em></p>`;
  const heading = '<h2>Answers added by the team</h2>';
  const nextStorage = /<h2[^>]*>\s*Answers added by the team\s*<\/h2>/i.test(currentBody)
    ? `${currentBody}${entry}`
    : `${currentBody}${heading}${entry}`;

  // UNCONFIRMED: Confluence v2 PUT /wiki/api/v2/pages/{id} response shape and version.message field.
  const updated = await conf(route`/wiki/api/v2/pages/${pageId}`, {
    method: 'PUT',
    body: JSON.stringify({
      id: pageId,
      status: 'current',
      title,
      body: { representation: 'storage', value: nextStorage },
      version: { number: currentVersion + 1, message: 'Added answer via Host Desk' },
    }),
  });
  return {
    id: String(updated?.id ?? pageId),
    url: await pageUrl(updated ?? page),
    version: Number(updated?.version?.number ?? currentVersion + 1),
  };
}

export async function getPageOwnerFallback(
  pageId: string,
): Promise<{ accountId?: string; source?: 'confluence-owner' | 'confluence-author' }> {
  try {
    // UNCONFIRMED: Confluence v2 GET /wiki/api/v2/pages/{id} fields ownerId and authorId.
    const page = await conf(route`/wiki/api/v2/pages/${pageId}`);
    if (page?.ownerId) return { accountId: String(page.ownerId), source: 'confluence-owner' };
    if (page?.authorId) return { accountId: String(page.authorId), source: 'confluence-author' };
  } catch (e) {
    console.warn(`getPageOwnerFallback failed for ${pageId}: ${String(e).slice(0, 150)}`);
  }
  return {};
}

/** CQL search for house manual pages. Returns page ids, best first. */
export async function searchManualPages(opts: { spaceKey?: string; propertyId?: string; text?: string }): Promise<string[]> {
  const parts = [`type = page`, `label = "${MANUAL_LABEL}"`];
  if (opts.spaceKey) parts.push(`space = "${opts.spaceKey}"`);
  if (opts.propertyId) parts.push(`label = "${propertyLabel(opts.propertyId)}"`);
  if (opts.text) parts.push(`text ~ "${opts.text.replace(/["\\]/g, ' ')}"`);
  const cql = parts.join(' AND ');
  const data = await conf(route`/wiki/rest/api/search?cql=${cql}&limit=10`);
  return (data?.results ?? [])
    .map((r: any) => r?.content?.id ?? r?.id)
    .filter(Boolean)
    .map(String);
}

/** Deletes Confluence pages created by Host Desk (house manuals, daily briefs, weekly reports). */
export async function clearHostDeskPages(
  spaceKey?: string,
): Promise<{ deleted: number; warnings: string[] }> {
  const parts = [
    'type = page',
    'label = "host-desk"',
    '(label = "house-manual" OR label = "daily-brief" OR label = "weekly-report")',
  ];
  if (spaceKey) parts.push(`space = "${spaceKey}"`);
  const cql = parts.join(' AND ');

  let deleted = 0;
  const warnings: string[] = [];
  try {
    const data = await conf(route`/wiki/rest/api/search?cql=${cql}&limit=100`);
    const ids = Array.from(
      new Set<string>(
        (data?.results ?? [])
          .map((r: any) => r?.content?.id ?? r?.id)
          .filter(Boolean)
          .map(String),
      ),
    );
    await inGroups(ids, 4, async (id) => {
      try {
        await conf(route`/wiki/api/v2/pages/${id}`, { method: 'DELETE' });
        deleted++;
      } catch (e) {
        warnings.push(`Could not delete Confluence page ${id} (check delete:page:confluence permission). ${String(e).slice(0, 100)}`);
      }
    });
  } catch (e) {
    warnings.push(`Could not search Host Desk Confluence pages: ${String(e).slice(0, 140)}`);
  }
  return { deleted, warnings };
}

export const UNIT_STATUS_MACRO_KEY = 'host-desk-unit-status';

/**
 * Storage format for the Host Desk unit status macro (Forge macro, UI Kit).
 * Copied from what the Confluence editor writes when the macro is inserted by
 * hand (checked on the demo site, 17 Dec 2026), without the optional
 * embedded-macro-context and fallback blocks. The extension key carries the
 * app id and environment id, so it comes from getAppContext() at runtime and
 * works in development and production alike.
 */
export function unitStatusMacroStorage(): string {
  const ctx = getAppContext();
  const env = ctx.environmentAri.environmentId;
  const key = `${ctx.appAri.appId}/${env}/static/${UNIT_STATUS_MACRO_KEY}`;
  const type = String(ctx.environmentType || 'DEVELOPMENT').toUpperCase();
  const title = type === 'PRODUCTION' ? 'Host Desk unit status' : `Host Desk unit status (${type[0]}${type.slice(1).toLowerCase()})`;
  const localId = randomUUID();
  return (
    '<ac:adf-extension><ac:adf-node type="extension">' +
    `<ac:adf-attribute key="extension-key">${key}</ac:adf-attribute>` +
    '<ac:adf-attribute key="extension-type">com.atlassian.ecosystem</ac:adf-attribute>' +
    '<ac:adf-attribute key="parameters">' +
    `<ac:adf-parameter key="local-id">${localId}</ac:adf-parameter>` +
    `<ac:adf-parameter key="extension-id">ari:cloud:ecosystem::extension/${key}</ac:adf-parameter>` +
    `<ac:adf-parameter key="extension-title">${title}</ac:adf-parameter>` +
    '<ac:adf-parameter key="layout">extension</ac:adf-parameter>' +
    `<ac:adf-parameter key="forge-environment">${type}</ac:adf-parameter>` +
    '<ac:adf-parameter key="render">native</ac:adf-parameter>' +
    '</ac:adf-attribute>' +
    `<ac:adf-attribute key="text">${title}</ac:adf-attribute>` +
    '<ac:adf-attribute key="layout">default</ac:adf-attribute>' +
    `<ac:adf-attribute key="local-id">${localId}</ac:adf-attribute>` +
    '</ac:adf-node></ac:adf-extension>'
  );
}

/**
 * Puts the unit status macro under the first paragraph of a house manual page,
 * unless it is already there. Returns true when the page changed.
 */
export async function addUnitStatusMacro(pageId: string, asAppMode = false): Promise<boolean> {
  const page = await conf(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, undefined, asAppMode);
  const body = String(page?.body?.storage?.value ?? '');
  if (body.includes(`/static/${UNIT_STATUS_MACRO_KEY}<`)) return false;
  const macro = unitStatusMacroStorage();
  const firstP = body.indexOf('</p>');
  const next = firstP >= 0 ? body.slice(0, firstP + 4) + macro + body.slice(firstP + 4) : macro + body;
  await conf(
    route`/wiki/api/v2/pages/${pageId}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        id: pageId,
        status: 'current',
        title: String(page?.title ?? 'House manual'),
        body: { representation: 'storage', value: next },
        version: { number: Number(page?.version?.number ?? 1) + 1, message: 'Added live unit status' },
      }),
    },
    asAppMode,
  );
  return true;
}

/** Full link to a page. v2 returns a relative _links.webui like "/spaces/KEY/pages/123/Title". */
async function pageUrl(p: any, asAppMode = false): Promise<string> {
  const webui: string = p?._links?.webui ?? '';
  const base: string = p?._links?.base ?? `${await siteUrl(asAppMode)}/wiki`;
  return webui ? `${base}${webui}` : '';
}
