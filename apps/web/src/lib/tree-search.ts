/**
 * The tree's search box, as in the game: every word must appear in a node's name or text. Commas
 * separate stats: "life, attack speed" finds nodes with either.
 */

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

/** The stats a query asks for, as typed, without blanks and repeats. */
export function termsOf(query: string): string[] {
  const terms = query
    .split(",")
    .map((term) => term.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const seen = new Set<string>();
  return terms.filter((term) => {
    const key = term.toLowerCase();
    return seen.has(key) ? false : (seen.add(key), true);
  });
}

/** Whether the text has every word of one term. Plain text, not a pattern. */
const hasTerm = (text: string, term: string) =>
  term
    .toLowerCase()
    .split(" ")
    .every((word) => text.includes(word));

/** Whether the text has any of the query's terms. An empty query leaves nothing out. */
export function matchesQuery(text: string, query: string): boolean {
  const terms = termsOf(query);
  const lower = text.toLowerCase();
  return terms.length === 0 || terms.some((term) => hasTerm(lower, term));
}

const textOf = (node: SearchNode) => `${node.name}\n${node.stats.join("\n")}`.toLowerCase();

/** The nodes matching any of the query's terms, by kind and then name. Empty finds nothing. */
export function searchNodes<T extends SearchNode>(nodes: readonly T[], query: string): T[] {
  const terms = termsOf(query);
  if (terms.length === 0) return [];
  return nodes
    .filter((node) => {
      // Masteries are pictures behind a cluster: they give nothing and cannot be allocated.
      if (node.kind === "mastery") return false;
      const text = textOf(node);
      return terms.some((term) => hasTerm(text, term));
    })
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.name.localeCompare(b.name));
}

/** How many of the found nodes have each term. */
export function countByTerm(
  found: readonly SearchNode[],
  query: string,
): { term: string; count: number }[] {
  return termsOf(query).map((term) => ({
    term,
    count: found.filter((node) => hasTerm(textOf(node), term)).length,
  }));
}
