/** The tree's search box, as in the game: every word must appear in a node's name or text. */

export type SearchKind =
  "small" | "notable" | "keystone" | "mastery" | "socket" | "ascendancy-start";

export interface SearchNode {
  id: number;
  name: string;
  kind: SearchKind;
  stats: readonly string[];
}

/** Keystones first: the rarest nodes are the ones a player is usually after. */
const ORDER: Record<SearchKind, number> = {
  keystone: 0,
  notable: 1,
  mastery: 2,
  socket: 3,
  "ascendancy-start": 4,
  small: 5,
};

/**
 * The nodes matching the query, by kind and then name. The query is plain text, not a pattern.
 * An empty query matches nothing; no `kinds`, or an empty list, means every kind.
 */
export function searchNodes<T extends SearchNode>(
  nodes: readonly T[],
  query: string,
  kinds: readonly SearchKind[] = [],
): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return nodes
    .filter((node) => kinds.length === 0 || kinds.includes(node.kind))
    .filter((node) => {
      const text = `${node.name}\n${node.stats.join("\n")}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.name.localeCompare(b.name));
}
