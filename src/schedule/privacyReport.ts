// Daily personal data report (Forge Privacy API). Host Desk stores Atlassian
// account ids only (Setup fallback people, cached team members, cleaning
// assignees, who marked a unit ready). Each day it reports them; for a closed
// account it erases the id everywhere. Host Desk stores no names or emails,
// so an "updated" account needs no refresh.
//
// Docs: https://developer.atlassian.com/platform/forge/runtime-reference/privacy-api/
//       https://developer.atlassian.com/cloud/jira/platform/user-privacy-developer-guide/

import { privacy } from '@forge/api';
import { eraseAccountId, storedAccountIds } from '../lib/store';

export async function runPrivacyReport(): Promise<{ reported: number; closed: number; updated: number }> {
  const accounts = await storedAccountIds();
  if (!accounts.length) return { reported: 0, closed: 0, updated: 0 };
  const updates = await privacy.reportPersonalData(accounts);
  let closed = 0;
  let updated = 0;
  for (const u of updates ?? []) {
    if (u.status === 'closed') {
      await eraseAccountId(u.accountId);
      closed++;
    } else if (u.status === 'updated') {
      updated++;
    }
  }
  return { reported: accounts.length, closed, updated };
}

/** Daily scheduledTrigger entry point. Never throws. */
export async function privacyReport(): Promise<void> {
  try {
    const r = await runPrivacyReport();
    console.log(`privacy report: ${r.reported} account id(s) reported, ${r.closed} closed and erased, ${r.updated} updated`);
  } catch (e) {
    console.warn('privacy report failed', String(e).slice(0, 200));
  }
}
