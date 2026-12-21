// Picks the cleaning and repairs teams from a list by team name. Pure logic, no Forge calls.

export interface NamedTeam {
  id: string;
  name: string;
}

const CLEANING = /clean|housekeep|turnover|laundry/i;
const REPAIRS = /repair|maint|fix|engineer|technic|facilit|handy/i;

/**
 * Teams saved in Setup win, except when both names say the opposite role: an
 * earlier Quick start picked teams by list order and could swap them.
 */
export function pickTeams<T extends NamedTeam>(
  teams: T[],
  saved: { cleaningTeamId?: string; repairsTeamId?: string } = {},
): { cleaning: T; repairs: T } | undefined {
  if (!teams.length) return undefined;
  const isCleaning = (t: T) => CLEANING.test(t.name) && !REPAIRS.test(t.name);
  const isRepairs = (t: T) => REPAIRS.test(t.name) && !CLEANING.test(t.name);

  const byName = { cleaning: teams.find(isCleaning), repairs: teams.find(isRepairs) };
  const cleaning = byName.cleaning ?? teams.find((t) => t !== byName.repairs) ?? teams[0];
  const repairs = byName.repairs ?? teams.find((t) => t !== cleaning) ?? cleaning;

  const savedCleaning = teams.find((t) => t.id === saved.cleaningTeamId);
  const savedRepairs = teams.find((t) => t.id === saved.repairsTeamId);
  if (savedCleaning && savedRepairs && isRepairs(savedCleaning) && isCleaning(savedRepairs)) {
    return { cleaning, repairs };
  }
  return { cleaning: savedCleaning ?? cleaning, repairs: savedRepairs ?? repairs };
}
