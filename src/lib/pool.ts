// Runs work a few items at a time. Forge stops a resolver after 25 seconds, so
// one-by-one Jira or Confluence calls time out once there are a few dozen items.

export async function inGroups<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(work));
}
