/** Stats kept lit on the map, each in a colour of its own. */
export interface StatLock {
  key: string;
  colour: string;
}

/** Far apart, and told apart from the map's own gold paths and blue frames when drawn as rings. */
export const LOCK_COLOURS = ["#ffd75e", "#4fd8ff", "#ff6fb5", "#7dff8a", "#b79bff", "#ff8a3c"];

/** Locks a stat in the first free colour, or lets go of it. Null when every colour is taken. */
export function toggleStatLock(locks: readonly StatLock[], key: string): StatLock[] | null {
  if (locks.some((lock) => lock.key === key)) return locks.filter((lock) => lock.key !== key);
  const colour = LOCK_COLOURS.find((c) => !locks.some((lock) => lock.colour === c));
  return colour ? [...locks, { key, colour }] : null;
}

/** The colours of each node that has one of these stats, in the order they were locked. */
export function tintsOf(
  locks: readonly StatLock[],
  nodes: ReadonlyMap<string, readonly number[]>,
): Map<number, string[]> {
  const tints = new Map<number, string[]>();
  for (const { key, colour } of locks) {
    for (const id of nodes.get(key) ?? []) tints.set(id, [...(tints.get(id) ?? []), colour]);
  }
  return tints;
}
