// Forge KVS storage for Host Desk.
//
// Key layout (all keys are app-private, per installation):
//   settings                      -> Settings
//   property:<propertyId>         -> Property (with its units)
//   bk:<checkOut>:<bookingId>     -> Booking  (prefix query = check-outs on a date)
//   to:<date>:<unitId>            -> TurnoverRecord (one cleaning task per unit per date)
//   tokey:<issueKey>              -> TurnoverKeyRecord (reverse lookup from Jira key to date/unit)
//   ready:<date>:<unitId>         -> ReadyRecord (unit marked clean/ready on date)
//   routine:<date>                -> RoutineRecord (morning routine lock + daily brief link)
//   trg:<issueKey>                -> ISO time when on-issue-created processed this key
//   teamcache:<role>              -> TeamCacheRecord (cached Teamwork Graph members for triggers/asApp)
//   gap:<propOrAny>:<8-char hash> -> ManualGap (questions the house manual could not answer)
//   manual:<propertyId>           -> house manual text, a fallback copy of the Confluence page
//   rr:cleaning | rr:repairs      -> round-robin counter (number)
//   sample:loaded                 -> ISO time the sample was loaded
//   act:<ISO time>:<4 hex chars>  -> ActivityEntry (newest activity log entries)
//   pdseen:<accountId>            -> ISO time Host Desk first held this account id (privacy reporting)
//
// Docs: https://developer.atlassian.com/platform/forge/storage-reference/kvs-api/

import { createHash } from 'node:crypto';
import { kvs, WhereConditions } from '@forge/kvs';
import { DEFAULT_TZ } from './dates';
import { clearHostDeskPages } from './confluence';
import { clearSampleIssues } from './jira';
import type {
  Booking,
  ManualGap,
  Property,
  ReadyRecord,
  RoutineRecord,
  Settings,
  TeamCacheRecord,
  TurnoverKeyRecord,
  TurnoverRecord,
  Unit,
} from './types';

const PAGE = 100; // KVS query page size. Check the storage limits page if this errors.

export async function listByPrefix<T>(prefix: string): Promise<{ key: string; value: T }[]> {
  const out: { key: string; value: T }[] = [];
  let cursor: string | undefined;
  // Safety stop at 50 pages so a bug can't loop forever.
  for (let i = 0; i < 50; i++) {
    let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(PAGE);
    if (cursor) q = q.cursor(cursor);
    const res = await q.getMany<T>();
    out.push(...(res.results as { key: string; value: T }[]));
    cursor = res.nextCursor;
    if (!cursor) break;
  }
  return out;
}

// ---------- settings ----------

export async function getSettings(): Promise<Settings> {
  const s = (await kvs.get<Settings>('settings')) ?? undefined;
  return {
    cleaners: [],
    fixers: [],
    timezone: DEFAULT_TZ,
    morningRoutine: true,
    morningHour: 7,
    autoPlanCleanings: true,
    ...(s ?? {}),
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next: Settings = { ...current, ...patch };
  await kvs.set('settings', next);
  return next;
}

// ---------- teamwork graph cache ----------

export async function getTeamCache(role: 'cleaning' | 'repairs'): Promise<TeamCacheRecord | undefined> {
  return (await kvs.get<TeamCacheRecord>(`teamcache:${role}`)) ?? undefined;
}

export async function saveTeamCache(role: 'cleaning' | 'repairs', rec: TeamCacheRecord): Promise<void> {
  await kvs.set(`teamcache:${role}`, rec);
}

// ---------- properties and units ----------

export async function listProperties(): Promise<Property[]> {
  const rows = await listByPrefix<Property>('property:');
  return rows.map((r) => r.value).sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveProperty(p: Property): Promise<void> {
  await kvs.set(`property:${p.id}`, p);
}

export async function allUnits(): Promise<(Unit & { propertyName: string })[]> {
  const props = await listProperties();
  return props.flatMap((p) => p.units.map((u) => ({ ...u, propertyName: p.name })));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Finds a property by id or a loose name match ("pine ridge", "kasauli"). */
export function matchProperty(props: Property[], text?: string): Property | undefined {
  if (!text) return undefined;
  const t = norm(text);
  return (
    props.find((p) => p.id === text) ??
    props.find((p) => norm(p.name) === t) ??
    props.find((p) => norm(p.name).includes(t) || t.includes(norm(p.name))) ??
    props.find((p) => norm(p.city) === t || norm(p.area) === t)
  );
}

/**
 * Finds a unit from loose text like "room 2", "A3", "deodar cottage".
 * Returns all matches so the caller can ask the user when more than one fits.
 */
export function matchUnits(props: Property[], text: string, propertyText?: string): (Unit & { property: Property })[] {
  const scope = propertyText ? [matchProperty(props, propertyText)].filter(Boolean) as Property[] : props;
  const units = (scope.length ? scope : props).flatMap((p) => p.units.map((u) => ({ ...u, property: p })));
  const t = norm(text);
  if (!t) return [];
  const exact = units.filter(
    (u) => u.id.toLowerCase() === text.toLowerCase() || norm(u.name) === t || (u.aliases ?? []).some((a) => norm(a) === t),
  );
  if (exact.length) return exact;
  // "studio a3 at aerocity" or "the deodar cottage": unit name contained in the text
  const contained = units.filter((u) => t.includes(norm(u.name)) || (u.aliases ?? []).some((a) => t.includes(norm(a))));
  if (contained.length) return contained;
  // "room2", "r2"
  const compact = t.replace(/\s+/g, '');
  return units.filter((u) => norm(u.name).replace(/\s+/g, '') === compact);
}

// ---------- bookings ----------

export async function saveBooking(b: Booking): Promise<void> {
  await kvs.set(`bk:${b.checkOut}:${b.id}`, b);
}

/** Saves bookings in batches of 25 using Forge KVS batchSet. */
/**
 * Replaces every stored booking. Keys carry the check-out date, so a reload
 * that moves a booking's dates would otherwise leave the old key behind as a
 * stale, overlapping stay.
 */
export async function replaceAllBookings(bookings: Booking[]): Promise<void> {
  const old = (await listByPrefix<Booking>('bk:')).map((r) => r.key);
  if (old.length) await deleteKeysBatch(old);
  await saveBookingsBatch(bookings);
}

export async function saveBookingsBatch(bookings: Booking[]): Promise<void> {
  const BATCH = 25;
  for (let i = 0; i < bookings.length; i += BATCH) {
    const chunk = bookings.slice(i, i + BATCH).map((b) => ({
      key: `bk:${b.checkOut}:${b.id}`,
      value: b,
    }));
    const res = await kvs.batchSet<Booking>(chunk);
    for (const err of res.failedKeys ?? []) {
      const item = chunk.find((c) => c.key === err.key);
      if (item) await kvs.set(item.key, item.value);
    }
  }
}

export async function deleteKeysBatch(keys: string[]): Promise<number> {
  const unique = Array.from(new Set(keys));
  const BATCH = 25;
  let deleted = 0;
  for (let i = 0; i < unique.length; i += BATCH) {
    const chunk = unique.slice(i, i + BATCH).map((key) => ({ key }));
    const res = await kvs.batchDelete(chunk);
    deleted += (res.successfulKeys ?? []).length;
    for (const err of res.failedKeys ?? []) {
      await kvs.delete(err.key).catch(() => undefined);
      deleted++;
    }
  }
  return deleted;
}

export async function deleteBooking(b: Booking): Promise<void> {
  await kvs.delete(`bk:${b.checkOut}:${b.id}`);
}

export async function checkoutsOn(date: string): Promise<Booking[]> {
  return (await listByPrefix<Booking>(`bk:${date}:`)).map((r) => r.value);
}

export async function allBookings(): Promise<Booking[]> {
  return (await listByPrefix<Booking>('bk:')).map((r) => r.value);
}

// ---------- turnovers ----------

export async function getTurnover(date: string, unitId: string): Promise<TurnoverRecord | undefined> {
  return (await kvs.get<TurnoverRecord>(`to:${date}:${unitId}`)) ?? undefined;
}

export async function saveTurnover(t: TurnoverRecord): Promise<void> {
  await kvs.set(`to:${t.date}:${t.unitId}`, t);
  await kvs.set(`tokey:${t.issueKey}`, { date: t.date, unitId: t.unitId } satisfies TurnoverKeyRecord);
}

export async function turnoversOn(date: string): Promise<TurnoverRecord[]> {
  return (await listByPrefix<TurnoverRecord>(`to:${date}:`)).map((r) => r.value);
}

export async function turnoverByIssueKey(issueKey: string): Promise<TurnoverKeyRecord | undefined> {
  return (await kvs.get<TurnoverKeyRecord>(`tokey:${issueKey}`)) ?? undefined;
}

// ---------- unit readiness ----------

export async function markReady(
  date: string,
  unitId: string,
  info: Omit<ReadyRecord, 'at'> = {},
): Promise<ReadyRecord> {
  const rec: ReadyRecord = { at: new Date().toISOString(), ...info };
  await kvs.set(`ready:${date}:${unitId}`, rec);
  return rec;
}

export async function unmarkReady(date: string, unitId: string): Promise<void> {
  await kvs.delete(`ready:${date}:${unitId}`);
}

export async function readyOn(date: string): Promise<Record<string, ReadyRecord>> {
  const prefix = `ready:${date}:`;
  const rows = await listByPrefix<ReadyRecord>(prefix);
  const out: Record<string, ReadyRecord> = {};
  for (const r of rows) {
    out[r.key.slice(prefix.length)] = r.value;
  }
  return out;
}

// ---------- house manual fallback copy ----------

export async function saveManualText(propertyId: string, text: string): Promise<void> {
  await kvs.set(`manual:${propertyId}`, text);
}

export async function getManualText(propertyId: string): Promise<string | undefined> {
  return (await kvs.get<string>(`manual:${propertyId}`)) ?? undefined;
}

// ---------- manual gaps ----------

export function gapIdFor(question: string, propertyId?: string): string {
  const clean = question.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const hash = createHash('sha256').update(clean).digest('hex').slice(0, 8);
  return `${propertyId || 'any'}:${hash}`;
}

export async function recordGap(question: string, propertyId?: string, unit?: string): Promise<ManualGap> {
  const id = gapIdFor(question, propertyId);
  const key = `gap:${id}`;
  const now = new Date().toISOString();
  const existing = (await kvs.get<ManualGap>(key)) ?? undefined;
  const next: ManualGap = existing
    ? {
        ...existing,
        lastAt: now,
        count: existing.count + 1,
        unit: unit ?? existing.unit,
        status: existing.status === 'answered' ? 'open' : existing.status,
      }
    : {
        id,
        question: question.trim(),
        propertyId,
        unit,
        firstAt: now,
        lastAt: now,
        count: 1,
        status: 'open',
      };
  await kvs.set(key, next);
  return next;
}

export async function listGaps(status?: ManualGap['status']): Promise<ManualGap[]> {
  const rows = await listByPrefix<ManualGap>('gap:');
  return rows
    .map((r) => r.value)
    .filter((g) => !status || g.status === status)
    .sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
}

export async function updateGap(id: string, patch: Partial<ManualGap>): Promise<ManualGap | undefined> {
  const key = id.startsWith('gap:') ? id : `gap:${id}`;
  const existing = (await kvs.get<ManualGap>(key)) ?? undefined;
  if (!existing) return undefined;
  const next: ManualGap = { ...existing, ...patch };
  await kvs.set(key, next);
  return next;
}

// ---------- morning routine lock ----------

export async function getRoutine(date: string): Promise<RoutineRecord | undefined> {
  return (await kvs.get<RoutineRecord>(`routine:${date}`)) ?? undefined;
}

export async function saveRoutine(date: string, rec: RoutineRecord): Promise<void> {
  await kvs.set(`routine:${date}`, rec);
}

// ---------- round robin ----------

/** Returns the next person from a list and moves the counter on. */
export async function nextFrom(list: string[], counterKey: 'rr:cleaning' | 'rr:repairs'): Promise<string | undefined> {
  if (!list.length) return undefined;
  const n = ((await kvs.get<number>(counterKey)) ?? 0) as number;
  await kvs.set(counterKey, n + 1);
  return list[n % list.length];
}

// ---------- sample data housekeeping ----------

export async function markSampleLoaded(): Promise<void> {
  await kvs.set('sample:loaded', new Date().toISOString());
}

export async function hasTriggerRun(issueKey: string): Promise<boolean> {
  return Boolean(await kvs.get<string>(`trg:${issueKey}`));
}

export async function markTriggerRun(issueKey: string): Promise<void> {
  await kvs.set(`trg:${issueKey}`, new Date().toISOString());
}

export async function sampleLoadedAt(): Promise<string | undefined> {
  return (await kvs.get<string>('sample:loaded')) ?? undefined;
}

export async function setKey<T>(key: string, value: T): Promise<void> {
  await kvs.set(key, value);
}

export async function deleteKey(key: string): Promise<void> {
  await kvs.delete(key);
}

// ---------- personal data (account ids) for the Forge Privacy API ----------
//
// Host Desk keeps only Atlassian account ids, never names or emails, in:
// settings.cleaners / settings.fixers, teamcache:<role>.members,
// to:<date>:<unit>.assigneeId and ready:<date>:<unit>.by.

/** Every stored account id with the oldest time Host Desk is known to have held it. */
export async function storedAccountIds(): Promise<{ accountId: string; updatedAt: string }[]> {
  const oldest = new Map<string, string>();
  const note = (id: string | undefined, at: string | undefined) => {
    if (!id) return;
    const prev = oldest.get(id);
    const when = at && !Number.isNaN(Date.parse(at)) ? at : new Date().toISOString();
    if (!prev || when < prev) oldest.set(id, when);
  };
  const settings = await getSettings();
  const loaded = await sampleLoadedAt();
  for (const id of [...settings.cleaners, ...settings.fixers]) note(id, loaded);
  for (const role of ['cleaning', 'repairs'] as const) {
    const cache = await getTeamCache(role);
    for (const id of cache?.members ?? []) note(id, cache?.at);
  }
  for (const r of await listByPrefix<TurnoverRecord>('to:')) note(r.value.assigneeId, loaded);
  for (const r of await listByPrefix<ReadyRecord>('ready:')) note(r.value.by, r.value.at);
  // The first time this job saw an id is also an upper bound on how old our copy is.
  for (const r of await listByPrefix<string>('pdseen:')) note(r.key.slice('pdseen:'.length), r.value);
  for (const [id, at] of oldest) {
    if (!(await kvs.get<string>(`pdseen:${id}`))) await kvs.set(`pdseen:${id}`, at);
  }
  return [...oldest].map(([accountId, updatedAt]) => ({ accountId, updatedAt }));
}

/** Removes one account id from everywhere Host Desk stores it (closed accounts). */
export async function eraseAccountId(accountId: string): Promise<number> {
  let changed = 0;
  const settings = await getSettings();
  const cleaners = settings.cleaners.filter((x) => x !== accountId);
  const fixers = settings.fixers.filter((x) => x !== accountId);
  if (cleaners.length !== settings.cleaners.length || fixers.length !== settings.fixers.length) {
    await saveSettings({ cleaners, fixers });
    changed++;
  }
  for (const role of ['cleaning', 'repairs'] as const) {
    const cache = await getTeamCache(role);
    if (cache?.members.includes(accountId)) {
      await saveTeamCache(role, { ...cache, members: cache.members.filter((x) => x !== accountId) });
      changed++;
    }
  }
  for (const r of await listByPrefix<TurnoverRecord>('to:')) {
    if (r.value.assigneeId === accountId) {
      await kvs.set(r.key, { ...r.value, assigneeId: undefined });
      changed++;
    }
  }
  for (const r of await listByPrefix<ReadyRecord>('ready:')) {
    if (r.value.by === accountId) {
      await kvs.set(r.key, { ...r.value, by: undefined });
      changed++;
    }
  }
  await kvs.delete(`pdseen:${accountId}`);
  return changed;
}

export interface ClearResult {
  kvsDeleted: number;
  issuesDeleted: number;
  issuesClosed: number;
  pagesDeleted: number;
  warnings: string[];
}

/** Deletes Host Desk KVS data, Confluence pages, and Jira sample/turnover/move/manual-gap items. Keeps settings. */
export async function clearSampleData(): Promise<ClearResult> {
  const settings = await getSettings();
  let issuesDeleted = 0;
  let issuesClosed = 0;
  let pagesDeleted = 0;
  const warnings: string[] = [];

  try {
    const res = await clearSampleIssues(settings.projectKey);
    issuesDeleted = res.deleted;
    issuesClosed = res.closed;
    warnings.push(...res.warnings);
  } catch (e) {
    warnings.push(`Could not clear Jira items (check project in Setup): ${String(e).slice(0, 150)}`);
  }

  try {
    const res = await clearHostDeskPages(settings.spaceKey);
    pagesDeleted = res.deleted;
    warnings.push(...res.warnings);
  } catch (e) {
    warnings.push(`Could not clear Confluence pages (check space in Setup): ${String(e).slice(0, 150)}`);
  }

  const keys: string[] = [];
  for (const prefix of ['property:', 'bk:', 'to:', 'tokey:', 'ready:', 'routine:', 'trg:', 'gap:', 'manual:', 'rr:', 'sample:', 'act:', 'pdseen:']) {
    for (const row of await listByPrefix<unknown>(prefix)) {
      keys.push(row.key);
    }
  }
  const kvsDeleted = keys.length ? await deleteKeysBatch(keys) : 0;
  return { kvsDeleted, issuesDeleted, issuesClosed, pagesDeleted, warnings };
}
