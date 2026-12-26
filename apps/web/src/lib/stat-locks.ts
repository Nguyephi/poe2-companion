/** Stats kept lit on the map, each in a colour of its own. */
export interface StatLock {
  key: string;
  colour: string;
}

/** Far apart, and none the map's own gold, green, red or white. */
export const LOCK_COLOURS = ["#4fd8ff", "#ff6fb5", "#d8ff3d", "#a98bff", "#ff8a3c", "#4a7dff"];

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
