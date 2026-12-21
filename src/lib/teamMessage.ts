// Plain-English line for a team in Setup > Check connections.
// Teamwork Graph is a Preview API and sometimes fails for a few minutes on Atlassian's side
// ("Permission checks are temporarily unavailable", graphStore/cypherQueryV2). When it does,
// Host Desk keeps working from the last good team list, so the message should say that calmly.
// The raw error is still logged by peopleFor() in teams.ts.

export interface TeamMessageInput {
  members: string[];
  source: 'teamwork-graph' | 'teamwork-graph-cache' | 'setup' | 'none';
  cachedAt?: string;
  error?: string;
}

function people(n: number): string {
  return n === 1 ? '1 person' : `${n} people`;
}

function savedAt(iso: string | undefined, timeZone: string): string {
  if (!iso) return 'earlier';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'earlier';
  try {
    return d.toLocaleString('en-GB', { timeZone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  }
}

const HICCUP = "Teamwork Graph didn't answer this time, which is usually a short hiccup on Atlassian's side.";

export function teamCheckMessage(t: TeamMessageInput, timeZone: string): string {
  const n = people(t.members.length);
  if (t.source === 'teamwork-graph') return `${n} from Teamwork Graph, checked just now.`;
  if (t.source === 'teamwork-graph-cache') {
    const line = `${n} from the saved Teamwork Graph team list (saved ${savedAt(t.cachedAt, timeZone)}).`;
    return t.error ? `${line} ${HICCUP} Assignments keep working. Press Check connections again in a few minutes.` : line;
  }
  if (t.source === 'setup') {
    return t.error ? `${n} picked in Setup. ${HICCUP} Host Desk is assigning to them for now.` : `${n} picked in Setup.`;
  }
  return 'No team found and no people picked in Setup.';
}
