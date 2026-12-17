// Who's on the cleaning team and the repairs team.
//
// First choice: Teamwork Graph (Preview), curated query `atlassianTeamMembers`.
// Cache: KVS `teamcache:<role>` keeps the last successful Teamwork Graph member
// list so triggers and scheduled jobs (which have no user) can still use it.
// Fallback: people picked in Setup (Settings.cleaners / Settings.fixers).
//
// Docs:
//   https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/
//   https://developer.atlassian.com/platform/teamwork-graph/curated-queries/
//
// NOT CONFIRMED (check in the Teamwork Graph playground on your site,
// https://<site>.atlassian.net/gateway/api/graphql/twg, before relying on it):
//   1. The team ARI format. We build `ari:cloud:identity::team/<teamId>`, where
//      teamId is the id at the end of the team's URL in the People directory.
//   2. The node type and fields returned by atlassianTeamMembers,
//      atlassianUserInTeams and atlassianTeamsBySpace.
//   3. Operation names (`hostdesk_teamMembers`, `hostdesk_userInTeams`,
//      `hostdesk_teamsBySpace`).
// Missing scopes don't error, they return empty results. Empty means "fall back".

import api from '@forge/api';
import { getPageOwnerFallback } from './confluence';
import { displayName, projectDetails } from './jira';
import { getTeamCache, saveTeamCache } from './store';
import type { Settings } from './types';

const MEMBERS_QUERY = `
query hostdesk_teamMembers($teamAri: ID!, $after: String) {
  atlassianTeamMembers(teamAri: $teamAri, first: 25, after: $after) {
    edges {
      node {
        __typename
        ... on AtlassianUser {
          id
        }
      }
    }
    pageInfo {
      hasNextPage
      endCursor
    }
  }
}`;

// UNCONFIRMED: verify atlassianUserInTeams edge/node fields in Teamwork Graph playground.
const USER_TEAMS_QUERY = `
query hostdesk_userInTeams($userId: ID!) {
  atlassianUserInTeams(userId: $userId, first: 25) {
    edges {
      node {
        __typename
        ... on AtlassianTeam {
          id
          displayName
        }
      }
    }
  }
}`;

// UNCONFIRMED: verify atlassianTeamsBySpace spaceAri format (ari:cloud:jira:<cloudId>:project/<projectId>) and node fields in Teamwork Graph playground.
const SPACE_TEAMS_QUERY = `
query hostdesk_teamsBySpace($spaceAri: ID!) {
  atlassianTeamsBySpace(spaceAri: $spaceAri, first: 25) {
    edges {
      node {
        __typename
        ... on AtlassianTeam {
          id
          displayName
        }
      }
    }
  }
}`;

// UNCONFIRMED: verify confluencePageOwners page ARI format (ari:cloud:confluence:<cloudId>:page/<pageId>) and node fields in Teamwork Graph playground.
const PAGE_OWNERS_QUERY = `
query hostdesk_pageOwners($id: ID!) {
  confluencePageOwners(id: $id, first: 5) {
    edges {
      node {
        __typename
        ... on AtlassianUser {
          id
        }
      }
    }
  }
}`;

export function teamAri(teamId: string): string {
  const t = teamId.trim();
  if (t.startsWith('ari:')) return t;
  // Accept a pasted team URL too: .../people/team/<id>
  const fromUrl = t.match(/team\/([0-9a-f-]{20,})/i)?.[1];
  return `ari:cloud:identity::team/${fromUrl ?? t}`;
}

export function teamShortId(ariOrId: string): string {
  const t = ariOrId.trim();
  const m = t.match(/team\/([^/?#]+)/i);
  return m?.[1] ?? t;
}

function accountIdFromAri(ari: string): string | undefined {
  // ari:cloud:identity::user/<accountId>
  const m = ari.match(/user\/(.+)$/);
  return m?.[1];
}

export interface TeamLookup {
  members: string[];
  source: 'teamwork-graph' | 'teamwork-graph-cache' | 'setup' | 'none';
  cachedAt?: string;
  error?: string;
}

export interface TeamSummary {
  id: string;
  ari: string;
  name: string;
  memberCount?: number;
}

/** Account ids of a team's members via Teamwork Graph. Throws on GraphQL errors. */
export async function teamMembers(teamId: string): Promise<string[]> {
  const ids: string[] = [];
  let after: string | undefined;
  for (let page = 0; page < 8; page++) {
    // requestTeamworkGraph exists on asUser() in @forge/api 8.x (checked in its type definitions).
    const res = await api
      .asUser()
      .requestTeamworkGraph(MEMBERS_QUERY, { teamAri: teamAri(teamId), after }, 'hostdesk_teamMembers');
    const json: any = await res.json().catch(() => null);
    if (json?.errors?.length) {
      throw new Error(json.errors.map((e: any) => e.message).join(' | '));
    }
    const conn = json?.data?.atlassianTeamMembers;
    for (const edge of conn?.edges ?? []) {
      const id = accountIdFromAri(String(edge?.node?.id ?? ''));
      if (id) ids.push(id);
    }
    if (!conn?.pageInfo?.hasNextPage) break;
    after = conn.pageInfo.endCursor;
  }
  return ids;
}

/** Display names for a team's members (capped at 15). Returns empty list on failure. */
export async function teamMemberNames(teamId: string): Promise<string[]> {
  if (!teamId.trim()) return [];
  try {
    const ids = (await teamMembers(teamId)).slice(0, 15);
    const names = await Promise.all(ids.map(async (id) => (await displayName(id)) ?? id));
    return names;
  } catch {
    return [];
  }
}

function parseTeamEdges(edges: any[]): TeamSummary[] {
  const out: TeamSummary[] = [];
  for (const edge of edges ?? []) {
    const node = edge?.node;
    const ari = String(node?.id ?? '').trim();
    if (!ari) continue;
    const id = teamShortId(ari);
    const name = String(node?.displayName ?? node?.name ?? id);
    out.push({ id, ari, name });
  }
  return out;
}

/** Teams the current user belongs to via Teamwork Graph. Missing scopes return empty. */
export async function myTeams(accountId: string): Promise<TeamSummary[]> {
  if (!accountId) return [];
  try {
    const userId = accountId.startsWith('ari:') ? accountId : `ari:cloud:identity::user/${accountId}`;
    const res = await api.asUser().requestTeamworkGraph(USER_TEAMS_QUERY, { userId }, 'hostdesk_userInTeams');
    const json: any = await res.json().catch(() => null);
    if (json?.errors?.length) {
      console.warn('myTeams graph error:', json.errors.map((e: any) => e.message).join(' | '));
      return [];
    }
    return parseTeamEdges(json?.data?.atlassianUserInTeams?.edges ?? []);
  } catch (e) {
    console.warn('myTeams failed:', String(e).slice(0, 200));
    return [];
  }
}

/** Teams linked to a Jira project via Teamwork Graph. Missing scopes return empty. */
export async function teamsForProject(projectKey: string, cloudId?: string): Promise<TeamSummary[]> {
  if (!projectKey || !cloudId) return [];
  try {
    const proj = await projectDetails(projectKey);
    if (!proj) return [];
    const spaceAri = `ari:cloud:jira:${cloudId}:project/${proj.id}`;
    const res = await api.asUser().requestTeamworkGraph(SPACE_TEAMS_QUERY, { spaceAri }, 'hostdesk_teamsBySpace');
    const json: any = await res.json().catch(() => null);
    if (json?.errors?.length) {
      console.warn('teamsForProject graph error:', json.errors.map((e: any) => e.message).join(' | '));
      return [];
    }
    return parseTeamEdges(json?.data?.atlassianTeamsBySpace?.edges ?? []);
  } catch (e) {
    console.warn('teamsForProject failed:', String(e).slice(0, 200));
    return [];
  }
}

/**
 * Cleaning or repairs people: Teamwork Graph first (updating KVS cache), then
 * cached Teamwork Graph members (for triggers/scheduled/asApp paths), then Setup picks.
 */
export async function peopleFor(
  role: 'cleaning' | 'repairs',
  settings: Settings,
  opts: { useCacheOnly?: boolean } = {},
): Promise<TeamLookup> {
  const teamId = role === 'cleaning' ? settings.cleaningTeamId : settings.repairsTeamId;
  const fallback = role === 'cleaning' ? settings.cleaners : settings.fixers;
  let error: string | undefined;

  if (opts.useCacheOnly) {
    const cached = await getTeamCache(role);
    if (cached?.members?.length && (!teamId || teamShortId(cached.teamId) === teamShortId(teamId))) {
      return { members: cached.members, source: 'teamwork-graph-cache', cachedAt: cached.at };
    }
    if (fallback?.length) return { members: fallback, source: 'setup' };
    return { members: [], source: 'none' };
  }

  if (teamId) {
    try {
      const members = await teamMembers(teamId);
      if (members.length) {
        const at = new Date().toISOString();
        await saveTeamCache(role, { members, at, teamId });
        return { members, source: 'teamwork-graph', cachedAt: at };
      }
      error = 'Teamwork Graph returned no members (check the team id and the read:graph scopes).';
    } catch (e) {
      error = `Teamwork Graph error: ${String(e).slice(0, 200)}`;
      console.warn(error);
    }

    const cached = await getTeamCache(role);
    if (cached?.members?.length && teamShortId(cached.teamId) === teamShortId(teamId)) {
      return { members: cached.members, source: 'teamwork-graph-cache', cachedAt: cached.at, error };
    }
  }

  if (fallback?.length) return { members: fallback, source: 'setup', error };
  return { members: [], source: 'none', error };
}

/** Finds a Confluence page owner: Teamwork Graph confluencePageOwners first, then Confluence ownerId/authorId. */
export async function pageOwner(
  pageId?: string,
  cloudId?: string,
): Promise<{ accountId?: string; source: 'teamwork-graph' | 'confluence-owner' | 'confluence-author' | 'none' }> {
  if (!pageId) return { source: 'none' };
  if (cloudId) {
    try {
      const id = `ari:cloud:confluence:${cloudId}:page/${pageId}`;
      const res = await api.asUser().requestTeamworkGraph(PAGE_OWNERS_QUERY, { id }, 'hostdesk_pageOwners');
      const json: any = await res.json().catch(() => null);
      const edges: any[] = json?.data?.confluencePageOwners?.edges ?? [];
      for (const edge of edges) {
        const accountId = accountIdFromAri(String(edge?.node?.id ?? ''));
        if (accountId) return { accountId, source: 'teamwork-graph' };
      }
    } catch (e) {
      console.warn('pageOwner Teamwork Graph lookup failed:', String(e).slice(0, 150));
    }
  }
  const fb = await getPageOwnerFallback(pageId);
  if (fb.accountId && fb.source) return { accountId: fb.accountId, source: fb.source };
  return { source: 'none' };
}
