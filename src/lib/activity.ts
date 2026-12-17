// Activity log stored in Forge KVS under act:<ISO time>:<4 random chars>.
// All KVS operations go through src/lib/store.ts (AGENTS.md rule 5).

import { randomBytes } from 'node:crypto';
import { deleteKey, listByPrefix, setKey } from './store';

export type ActivityActor = 'rovo' | 'screen' | 'trigger' | 'schedule';

export type ActivityEntry = {
  at: string; // ISO timestamp
  actor: ActivityActor;
  kind: string;
  text: string;
  issueKey?: string;
  unitId?: string;
  url?: string;
};

/** Appends an activity entry and prunes old entries beyond 300. Never throws. */
export async function logActivity(entry: Omit<ActivityEntry, 'at'>): Promise<void> {
  try {
    const at = new Date().toISOString();
    const rand = randomBytes(2).toString('hex');
    const record: ActivityEntry = { at, ...entry };
    await setKey(`act:${at}:${rand}`, record);
    await pruneActivity(300);
  } catch (e) {
    console.warn('logActivity failed', e);
  }
}

/** Returns up to `limit` activity entries, newest first. */
export async function listActivity(limit = 40): Promise<ActivityEntry[]> {
  const rows = await listByPrefix<ActivityEntry>('act:');
  return rows
    .map((r) => r.value)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

/** Deletes the oldest activity entries beyond `keep`. */
export async function pruneActivity(keep = 300): Promise<number> {
  const rows = await listByPrefix<ActivityEntry>('act:');
  if (rows.length <= keep) return 0;
  rows.sort((a, b) => a.key.localeCompare(b.key));
  const toDelete = rows.slice(0, rows.length - keep);
  for (const row of toDelete) {
    await deleteKey(row.key);
  }
  return toDelete.length;
}
