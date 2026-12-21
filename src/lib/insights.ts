// Fault categorization and repeat-fault insights across Host Desk guest issues.
//
// Docs:
//   https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/#api-rest-api-3-search-jql-get

import api, { route } from '@forge/api';
import { getSettings, listProperties } from './store';

export type FaultCategory =
  | 'ac'
  | 'hot water'
  | 'wifi'
  | 'power'
  | 'water'
  | 'lock and keys'
  | 'appliance'
  | 'other';

export interface RepeatFaultItem {
  key: string;
  summary: string;
  status: string;
  created: string;
  resolutionDate?: string;
}

export interface RepeatFaultGroup {
  unitId: string;
  unitName: string;
  propertyName: string;
  category: FaultCategory;
  categoryLabel: string;
  count: number;
  latestAt: string;
  keys: string[];
  items: RepeatFaultItem[];
}

export function stripUnitPrefix(summary: string): string {
  return summary.replace(/^\[[^\]]+\]\s*/, '').trim();
}

export function faultCategory(text: string): FaultCategory {
  const s = text.toLowerCase();
  if (/\b(ac|a\/c|air\s*cond(?:itioner|itioning)?|cooling|thermostat)\b/.test(s)) return 'ac';
  if (/\b(geyser|hot\s+water|water\s+heater|shower|water\s+heating)\b/.test(s)) return 'hot water';
  if (/\b(wi-?fi|internet|router|network|broadband)\b/.test(s)) return 'wifi';
  if (/\b(power|mcb|inverter|electric(?:ity|al)?|tripped|trip|voltage|fuse|light(?:s)?)\b/.test(s)) return 'power';
  if (/\b(tap|leak(?:ing|s)?|pipe|tank|pressure|flush|drain|water|sink|toilet|plumbing)\b/.test(s)) return 'water';
  if (/\b(lock(?:ed|box)?|keys?|door|latch|keypad|code)\b/.test(s)) return 'lock and keys';
  if (/\b(fridge|refrigerator|microwave|kettle|tv|television|washing\s*machine|washer|iron|heater|blower|stove|gas|toaster|oven)\b/.test(s)) {
    return 'appliance';
  }
  return 'other';
}

export function categoryLabel(cat: FaultCategory): string {
  switch (cat) {
    case 'ac':
      return 'AC';
    case 'hot water':
      return 'hot water';
    case 'wifi':
      return 'Wi-Fi';
    case 'power':
      return 'power';
    case 'water':
      return 'water';
    case 'lock and keys':
      return 'lock and keys';
    case 'appliance':
      return 'appliance';
    default:
      return 'other';
  }
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function repeatFaultSentence(totalCount: number, category: FaultCategory, unitName: string): string {
  return `This is the ${ordinal(totalCount)} ${categoryLabel(category)} fault in ${unitName} in 30 days. Consider replacing the part instead of another repair.`;
}

interface RawFaultIssue {
  key: string;
  summary: string;
  status: string;
  labels: string[];
  created: string;
  resolutionDate?: string;
  isDuplicate: boolean;
}

function isDuplicateIssue(fields: any, labels: string[]): boolean {
  if (labels.includes('duplicate')) return true;
  const links: any[] = Array.isArray(fields?.issuelinks) ? fields.issuelinks : [];
  return links.some((link) => /duplicate/i.test(String(link?.type?.name ?? '')) && Boolean(link?.outwardIssue));
}

async function fetchGuestIssuesInWindow(
  days: number,
  unitId?: string,
  opts?: { asApp?: boolean; projectKey?: string },
): Promise<RawFaultIssue[]> {
  const projectKey = opts?.projectKey ?? (await getSettings()).projectKey;
  const parts = ['labels = host-desk', 'labels = guest-issue', `created >= -${Math.max(1, Math.floor(days))}d`];
  if (projectKey) parts.unshift(`project = "${projectKey}"`);
  if (unitId) parts.push(`labels = "unit-${unitId}"`);
  const jql = `${parts.join(' AND ')} ORDER BY created DESC`;

  // UNCONFIRMED: live /rest/api/3/search/jql return of fields.resolutiondate when resolved in Jira Cloud.
  const path = route`/rest/api/3/search/jql?jql=${jql}&maxResults=100&fields=summary,status,labels,created,resolutiondate,issuelinks`;
  const res = opts?.asApp
    ? await api.asApp().requestJira(path, { headers: { Accept: 'application/json' } })
    : await api.asUser().requestJira(path, { headers: { Accept: 'application/json' } });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Jira ${res.status}: ${text.slice(0, 200)}`);
  }
  const data: any = await res.json();
  return (data?.issues ?? [])
    .map((i: any): RawFaultIssue => {
      const labels = Array.isArray(i.fields?.labels) ? i.fields.labels.map(String) : [];
      return {
        key: String(i.key),
        summary: String(i.fields?.summary ?? ''),
        status: String(i.fields?.status?.name ?? ''),
        labels,
        created: String(i.fields?.created ?? ''),
        resolutionDate: i.fields?.resolutiondate ? String(i.fields.resolutiondate) : undefined,
        isDuplicate: isDuplicateIssue(i.fields, labels),
      };
    })
    .filter((i: RawFaultIssue) => !i.isDuplicate);
}

export async function countUnitCategoryFaults(
  unitId: string,
  category: FaultCategory,
  days = 30,
  opts?: { asApp?: boolean; projectKey?: string; excludeKey?: string },
): Promise<{ count: number; keys: string[] }> {
  const issues = await fetchGuestIssuesInWindow(days, unitId, opts);
  const matching = issues.filter((i) => {
    if (opts?.excludeKey && i.key === opts.excludeKey) return false;
    return faultCategory(stripUnitPrefix(i.summary)) === category;
  });
  return { count: matching.length, keys: matching.map((i) => i.key) };
}

export async function repeatFaults(
  days = 30,
  unitId?: string,
  opts?: { asApp?: boolean; projectKey?: string },
): Promise<RepeatFaultGroup[]> {
  const [issues, props] = await Promise.all([fetchGuestIssuesInWindow(days, unitId, opts), listProperties()]);
  const unitMap = new Map<string, { unitName: string; propertyName: string }>();
  for (const p of props) {
    for (const u of p.units) unitMap.set(u.id, { unitName: u.name, propertyName: p.name });
  }

  const groups = new Map<string, { unitId: string; category: FaultCategory; items: RepeatFaultItem[] }>();
  for (const issue of issues) {
    const uLabel = issue.labels.find((l) => l.startsWith('unit-'));
    const uId = uLabel ? uLabel.slice('unit-'.length) : undefined;
    if (!uId) continue;
    if (unitId && uId !== unitId) continue;
    const cat = faultCategory(stripUnitPrefix(issue.summary));
    const gk = `${uId}::${cat}`;
    let g = groups.get(gk);
    if (!g) {
      g = { unitId: uId, category: cat, items: [] };
      groups.set(gk, g);
    }
    g.items.push({
      key: issue.key,
      summary: issue.summary,
      status: issue.status,
      created: issue.created,
      resolutionDate: issue.resolutionDate,
    });
  }

  const out: RepeatFaultGroup[] = [];
  for (const g of groups.values()) {
    if (g.items.length < 2) continue;
    g.items.sort((a, b) => b.created.localeCompare(a.created));
    const meta = unitMap.get(g.unitId);
    out.push({
      unitId: g.unitId,
      unitName: meta?.unitName ?? g.unitId,
      propertyName: meta?.propertyName ?? '',
      category: g.category,
      categoryLabel: categoryLabel(g.category),
      count: g.items.length,
      latestAt: g.items[0].created,
      keys: g.items.map((i) => i.key),
      items: g.items,
    });
  }

  return out.sort((a, b) => b.latestAt.localeCompare(a.latestAt) || b.count - a.count);
}
