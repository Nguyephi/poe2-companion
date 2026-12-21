/**
 * Finds a strong set of passive nodes for an objective: a weight per stat key of the tally. It is
 * the best set the search found, not a proven best one (picking the best connected set of nodes on
 * a graph is NP-hard).
 *
 * The allocation rules are the ones the tree page plays by (apps/web/src/lib/tree-allocation.ts):
 * a node can be taken unless it is blighted, another class's start, or an ascendancy node of an
 * ascendancy other than the character's; everything allocated joins the roots (the class start and
 * the ascendancy start, which are free) through allocated nodes. Main-tree paths run only through
 * main-tree nodes, ascendancy paths only through the character's ascendancy nodes.
 *
 * The search:
 * 1. Pinned nodes are joined first, nearest first, each by a shortest path from what is already
 *    allocated. They and their paths count against the budget.
 * 2. Main tree, then ascendancy: the set grows by "chunks", a shortest path from the allocated set
 *    to a node. Among shortest paths the one worth the most is used. A chunk is ranked by the value
 *    of its new nodes divided by its length. A beam of `effort` partial sets is kept per number of
 *    points spent: each set is grown by its `effort` best chunks, and at every point count the
 *    `effort` best distinct sets go on. With effort 1 this is plain greedy.
 * 3. Local improvement: remove a leaf or a small dangling branch (up to MAX_BRANCH nodes, never a
 *    root or pinned node), regrow the same number of points, and keep the swap if it scores
 *    strictly more; repeated until nothing improves or MAX_SWAPS. It runs on the plain greedy set
 *    (regrowing greedily: this is exactly the effort-1 result) and, with effort above 1, on the
 *    beam's IMPROVE_TOP best finished sets (regrowing with a beam of REFILL_EFFORT). The best
 *    improved set wins, so any effort scores at least what effort 1 scores. A larger effort above
 *    1 is usually better but not always: a beam is not monotone in its width.
 *
 * A node's value is its own stat lines scored by the objective; the objective is linear in the
 * tally, so a set's score is the sum of its nodes' values. Ties go to the lowest node id
 * everywhere, and the nodes are sorted by id first, so the same input gives the same output in any
 * order. Pure: no randomness, no clock.
 */
import { tally, type StatRow } from "./stat-tally";

export interface OptimizerNode {
  id: number;
  kind: string;
  stats: readonly string[];
  links: readonly number[];
  ascendancy?: string;
  blighted?: boolean;
  classStart?: readonly number[];
}

/** Weight per tally key (StatRow.key). Missing key = 0. */
export type Objective = Readonly<Record<string, number>>;

export interface OptimizeInput {
  nodes: readonly OptimizerNode[];
  /** Free, always allocated: the class start and, with an ascendancy, its start. */
  roots: readonly number[];
  classIndex: number;
  /** The character's ascendancy id (`Shadow1`), or null. */
  ascendancy: string | null;
  objective: Objective;
  /** Points to spend beyond the roots. */
  budget: { main: number; ascendancy: number };
  /** Must stay allocated, with the paths that join them. Unreachable or forbidden ones are skipped. */
  pinned?: readonly number[];
  /** Beam width: larger is slower and usually better. Default 4, at most 64. */
  effort?: number;
}

export interface OptimizeResult {
  /** Every allocated node, roots and pinned included, each after a neighbour (roots first). */
  allocated: number[];
  score: number;
  /** Points spent on the main tree and on the ascendancy, roots not counted. */
  main: number;
  ascendancy: number;
}

export type ObjectivePreset =
  "attack-speed" | "elemental-damage" | "life-defences" | "minions" | "critical";

const EPS = 1e-9;
/** "More" multiplies where "increased" adds, so one point of it is worth more. */
const MORE_WEIGHT = 1.5;
/** "+5 to any Attribute" is a choice the player makes, not a stat: scored 0. */
const CHOICE = /\bany Attribute\b/;
const DEFAULT_EFFORT = 4;
const MAX_EFFORT = 64;
const MAX_BRANCH = 8;
const MAX_SWAPS = 200;
/** How many of the beam's finished sets get local improvement (plus the greedy one). */
const IMPROVE_TOP = 4;
/** Beam width used to regrow during local improvement; kept small, it runs many times. */
const REFILL_EFFORT = 2;

// ---------------------------------------------------------------------------------------------
// Scoring

const weightOf = (objective: Objective, key: string): number =>
  Object.prototype.hasOwnProperty.call(objective, key) ? (objective[key] ?? 0) : 0;

function scoreRows(rows: readonly StatRow[], objective: Objective): number {
  let total = 0;
  for (const row of rows) {
    const weight = weightOf(objective, row.key);
    const value = row.values[0];
    if (weight === 0 || value === undefined || CHOICE.test(row.key)) continue;
    total += weight * value * (row.kind === "more" ? MORE_WEIGHT : 1);
  }
  return total;
}

/**
 * The tally of the nodes' stats scored by the objective: Σ weight(key) × the row's first value,
 * "more" rows counting 1.5 times. Each node counts once; unknown ids are ignored.
 */
export function scoreAllocation(
  nodes: readonly OptimizerNode[],
  ids: Iterable<number>,
  objective: Objective,
): number {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const lines: string[] = [];
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    const node = byId.get(id);
    if (node) lines.push(...node.stats);
  }
  return scoreRows(tally(lines), objective);
}

// ---------------------------------------------------------------------------------------------
// Presets

interface PresetTable {
  /** Whole-key patterns (anchored): the first that matches gives the key's weight. */
  weights: readonly (readonly [RegExp, number])[];
  /** Whether lines about minions and companions may count (only the minions preset). */
  minions?: true;
}

/**
 * Keys no preset weights, whatever its pattern says: drawbacks and one-off events (Lose, Recover,
 * Regenerate, Sacrifice), conditions (while, when, if, per, for each), lines about enemies, shades,
 * or hits taken, and lines that only apply to an item slot ("Body Armour grants").
 */
const NEVER =
  /\b(?:Lose|Recover|Regenerate|Sacrifice|while|when|if|per|for each|Enemies|Shades?|Body Armour grants)\b|\bagainst you\b/i;
/** Lines about someone other than the character, left out of every preset but minions. */
const SOMEONE_ELSE =
  /\b(?:Minions?|Companions?|Totems?|Ballistas?|Allies|Herald|Thorns|Hazards)\b/i;

const ELEMENT = "(?:Fire|Cold|Lightning|Elemental)";

/**
 * Preset tables. A key must match a whole pattern, so the stat kind counts as well as the
 * keyword: "#% increased maximum Life" is weighted, flat "+# to maximum Life" is not (flat amounts
 * and percentages are not comparable, so flat lines are left out). Weights compare the numbers as
 * written: 1% of one stat is worth 1% of another. Lines restricted to a weapon type count half.
 */
const PRESETS: Record<ObjectivePreset, PresetTable> = {
  // Attack and skill speed. Cast speed alone is left out.
  "attack-speed": {
    weights: [
      [/^#% (?:increased|more) (?:Melee )?(?:Attack|Skill|Attack and Cast) Speed$/, 1],
      [/^#% increased Attack Speed with [A-Z][\w ]+$/, 0.5],
    ],
  },
  // Fire, cold, lightning and elemental damage, extra damage as an element, and penetration.
  "elemental-damage": {
    weights: [
      [new RegExp(`^#% (?:increased|more) (?:Attack )?${ELEMENT} Damage(?: with Attacks)?$`), 1],
      [new RegExp(`^Gain #% of (?:(?:Physical|Elemental) )?Damage as Extra ${ELEMENT} Damage$`), 1],
      [new RegExp(`^(?:Attack )?Damage Penetrates #% (?:of Enemy )?${ELEMENT} Resistances?$`), 1],
    ],
  },
  // Life and resistances in full; armour, evasion and energy shield at half.
  "life-defences": {
    weights: [
      [/^#% (?:increased|more) maximum Life(?:, Mana and Energy Shield)?$/, 1],
      [/^\+#% to (?:all Elemental|Fire|Cold|Lightning|Chaos) Resistances?$/, 1],
      [/^\+#% to Maximum (?:Fire|Cold|Lightning|Chaos) Resistance$/, 1],
      [
        /^#% (?:increased|more) (?:Armour|Evasion Rating|maximum Energy Shield|Armour and Evasion Rating|Armour, Evasion and Energy Shield)$/,
        0.5,
      ],
    ],
  },
  // What minions and companions get: damage, speed, life, resistances, area, crit.
  minions: {
    minions: true,
    weights: [
      [/^(?:Minions|Companions) deal #% increased (?:Physical )?Damage$/, 1],
      [
        /^(?:Minions|Companions) have #% increased (?:Attack Speed|Cast Speed|Attack and Cast Speed|maximum Life|Area of Effect|Critical Damage Bonus|Evasion Rating)$/,
        1,
      ],
      [
        /^(?:Minions|Companions) have \+#% to (?:all Elemental|Fire|Cold|Lightning|Chaos) Resistances?$/,
        1,
      ],
      [
        /^(?:Minions|Companions) gain #% (?:of (?:Elemental|Physical) )?Damage as (?:Extra )?\w+ Damage$/i,
        1,
      ],
    ],
  },
  // Critical hit chance and critical damage bonus.
  critical: {
    weights: [
      [/^#% increased Critical (?:Hit Chance|Damage Bonus|Spell Damage Bonus)$/, 1],
      [/^#% increased Critical Hit Chance for Spells$/, 1],
      [/^#% increased Critical Damage Bonus for Attack Damage$/, 1],
      [/^#% increased Critical Damage Bonus with [A-Z][\w ]+$/, 0.5],
    ],
  },
};

/** An objective for a preset, over the tally keys that exist (only keys with a value, `#`). */
export function presetObjective(preset: ObjectivePreset, keys: readonly string[]): Objective {
  const table = PRESETS[preset];
  const objective: Record<string, number> = {};
  for (const key of [...new Set(keys)].sort()) {
    if (!key.includes("#") || NEVER.test(key)) continue;
    if (!table.minions && SOMEONE_ELSE.test(key)) continue;
    const weight = table.weights.find(([pattern]) => pattern.test(key))?.[1];
    if (weight !== undefined) objective[key] = weight;
  }
  return objective;
}

// ---------------------------------------------------------------------------------------------
// Graph

const MAIN = 1;
const ASCENDANCY = 2;
const ANY = MAIN | ASCENDANCY;

interface Graph {
  n: number;
  /** Index to node id, ascending: lower index means lower id. */
  ids: Int32Array;
  indexOf: Map<number, number>;
  /** Links as adjacency lists: the neighbours of i are adj[start[i]..start[i + 1]), ascending. */
  start: Int32Array;
  adj: Int32Array;
  value: Float64Array;
  /** MAIN, ASCENDANCY (the character's), or 0 for never allocatable. */
  kind: Uint8Array;
  root: Uint8Array;
}

function buildGraph(input: OptimizeInput): Graph {
  const sorted = [...input.nodes].sort((a, b) => a.id - b.id);
  const nodes = sorted.filter((node, at) => at === 0 || sorted[at - 1]?.id !== node.id);
  const n = nodes.length;
  const ids = new Int32Array(n);
  const indexOf = new Map<number, number>();
  nodes.forEach((node, at) => {
    ids[at] = node.id;
    indexOf.set(node.id, at);
  });

  const neighbours: Set<number>[] = nodes.map(() => new Set());
  nodes.forEach((node, at) => {
    for (const link of node.links) {
      const other = indexOf.get(link);
      if (other === undefined || other === at) continue;
      neighbours[at]?.add(other);
      neighbours[other]?.add(at);
    }
  });
  const start = new Int32Array(n + 1);
  neighbours.forEach((set, at) => (start[at + 1] = (start[at] ?? 0) + set.size));
  const adj = new Int32Array(start[n] ?? 0);
  neighbours.forEach((set, at) =>
    adj.set(
      [...set].sort((a, b) => a - b),
      start[at],
    ),
  );

  const value = new Float64Array(n);
  const kind = new Uint8Array(n);
  nodes.forEach((node, at) => {
    value[at] = scoreRows(tally(node.stats), input.objective);
    if (node.blighted) kind[at] = 0;
    else if (node.classStart && !node.classStart.includes(input.classIndex)) kind[at] = 0;
    else if (node.ascendancy !== undefined) {
      kind[at] = input.ascendancy !== null && node.ascendancy === input.ascendancy ? ASCENDANCY : 0;
    } else kind[at] = MAIN;
  });
  const root = new Uint8Array(n);
  for (const id of input.roots) {
    const at = indexOf.get(id);
    if (at !== undefined) root[at] = 1;
  }
  return { n, ids, indexOf, start, adj, value, kind, root };
}

// ---------------------------------------------------------------------------------------------
// Search

interface State {
  /** Allocated node indexes, ascending. */
  members: Int32Array;
  hash: number;
  score: number;
}

const mix = (i: number): number => {
  let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
};

function makeState(members: Int32Array, score: number): State {
  let hash = 0;
  for (const m of members) hash = (hash + mix(m)) >>> 0;
  return { members, hash, score };
}

/** Lexicographic order of two ascending index lists: the one with lower ids first. */
function compareMembers(a: Int32Array, b: Int32Array): number {
  const length = Math.min(a.length, b.length);
  for (let at = 0; at < length; at++) {
    const d = (a[at] ?? 0) - (b[at] ?? 0);
    if (d !== 0) return d;
  }
  return a.length - b.length;
}

/** Better first: higher score, then the lower ids. */
const byScore = (a: State, b: State) =>
  a.score > b.score + EPS ? -1 : b.score > a.score + EPS ? 1 : compareMembers(a.members, b.members);

const sameMembers = (a: Int32Array, b: Int32Array) =>
  a.length === b.length && compareMembers(a, b) === 0;

interface Chunk {
  end: number;
  ratio: number;
}

class Search {
  private readonly mark: Uint8Array;
  private readonly stamp: Uint32Array;
  private epoch = 0;
  private readonly dist: Int32Array;
  private readonly parent: Int32Array;
  private readonly gain: Float64Array;
  private readonly queue: Int32Array;

  constructor(private readonly g: Graph) {
    this.mark = new Uint8Array(g.n);
    this.stamp = new Uint32Array(g.n);
    this.dist = new Int32Array(g.n);
    this.parent = new Int32Array(g.n);
    this.gain = new Float64Array(g.n);
    this.queue = new Int32Array(g.n);
  }

  private nextEpoch(): number {
    if (this.epoch === 0xffffffff) {
      this.stamp.fill(0);
      this.epoch = 0;
    }
    return ++this.epoch;
  }

  /**
   * Breadth-first from all members through unallocated nodes of the pass, at most `limit` steps.
   * For each node reached: its distance, and among its shortest paths the one worth the most (ties:
   * lowest parent id). Returns where the reached nodes sit in `queue`. Members must be marked.
   */
  private spread(members: Int32Array, pass: number, limit: number): [number, number] {
    const { start, adj, kind, value } = this.g;
    const { mark, stamp, dist, parent, gain, queue } = this;
    const epoch = this.nextEpoch();
    let tail = 0;
    for (const m of members) {
      stamp[m] = epoch;
      dist[m] = 0;
      gain[m] = 0;
      parent[m] = -1;
      queue[tail++] = m;
    }
    const first = tail;
    for (let head = 0; head < tail; head++) {
      const u = queue[head] as number;
      const d = dist[u] as number;
      if (d >= limit) break;
      const here = gain[u] as number;
      for (let e = start[u] as number, end = start[u + 1] as number; e < end; e++) {
        const w = adj[e] as number;
        if (mark[w] || ((kind[w] as number) & pass) === 0) continue;
        const through = here + (value[w] as number);
        if (stamp[w] !== epoch) {
          stamp[w] = epoch;
          dist[w] = d + 1;
          gain[w] = through;
          parent[w] = u;
          queue[tail++] = w;
        } else if (dist[w] === d + 1) {
          const was = gain[w] as number;
          if (through > was + EPS || (through >= was - EPS && u < (parent[w] as number))) {
            gain[w] = through;
            parent[w] = u;
          }
        }
      }
    }
    return [first, tail];
  }

  /** The path to a node reached by the last spread, nearest the set first. */
  private pathTo(end: number): number[] {
    const path: number[] = [];
    for (let at = end; (this.dist[at] as number) > 0; at = this.parent[at] as number) path.push(at);
    return path.reverse();
  }

  private setMarks(members: Int32Array, on: 0 | 1) {
    for (const m of members) this.mark[m] = on;
  }

  /** The `count` best chunks of the last spread: best ratio, then lowest end id. */
  private bestChunks(first: number, tail: number, count: number): Chunk[] {
    const best: Chunk[] = [];
    for (let at = first; at < tail; at++) {
      const end = this.queue[at] as number;
      const ratio = (this.gain[end] as number) / (this.dist[end] as number);
      if (best.length === count) {
        const last = best[count - 1] as Chunk;
        if (!(ratio > last.ratio + EPS || (ratio >= last.ratio - EPS && end < last.end))) continue;
        best.pop();
      }
      let place = best.length;
      while (place > 0) {
        const prev = best[place - 1] as Chunk;
        if (ratio > prev.ratio + EPS || (ratio >= prev.ratio - EPS && end < prev.end)) place--;
        else break;
      }
      best.splice(place, 0, { end, ratio });
    }
    return best;
  }

  private extend(state: State, path: readonly number[]): State {
    const added = [...path].sort((a, b) => a - b);
    const members = new Int32Array(state.members.length + added.length);
    let i = 0;
    let j = 0;
    let k = 0;
    while (i < state.members.length || j < added.length) {
      const a = state.members[i];
      const b = added[j];
      if (b === undefined || (a !== undefined && a < b))
        members[k++] = state.members[i++] as number;
      else members[k++] = added[j++] as number;
    }
    let hash = state.hash;
    let score = state.score;
    for (const at of path) {
      hash = (hash + mix(at)) >>> 0;
      score += this.g.value[at] as number;
    }
    return { members, hash, score };
  }

  /**
   * Grows `base` by up to `budget` nodes of the pass with a beam of `effort` sets per point count.
   * Spends the whole budget unless nothing more can be reached.
   */
  grow(base: State, pass: number, budget: number, effort: number): State {
    return this.growAll(base, pass, budget, effort)[0] ?? base;
  }

  /** Like `grow`, but every distinct finished set of the beam, best first. */
  growAll(base: State, pass: number, budget: number, effort: number): State[] {
    if (!(budget > 0)) return [base];
    budget = Math.min(budget, this.g.n);
    const levels: State[][] = Array.from({ length: budget + 1 }, () => []);
    levels[0]?.push(base);
    let top = -1;
    let finished: State[] = [];
    const finish = (level: number, state: State) => {
      if (level > top) {
        top = level;
        finished = [];
      }
      if (level === top) finished.push(state);
    };
    for (let level = 0; level <= budget; level++) {
      const states = distinctBest(levels[level] ?? [], effort);
      levels[level] = [];
      for (const state of states) {
        if (level === budget) {
          finish(level, state);
          continue;
        }
        this.setMarks(state.members, 1);
        const [first, tail] = this.spread(state.members, pass, budget - level);
        const chunks = this.bestChunks(first, tail, effort);
        const children = chunks.map(({ end }) => {
          const path = this.pathTo(end);
          return { path, length: path.length };
        });
        this.setMarks(state.members, 0);
        if (children.length === 0) finish(level, state);
        for (const { path, length } of children) {
          levels[level + length]?.push(this.extend(state, path));
        }
      }
    }
    return distinctBest(finished, finished.length);
  }

  /**
   * Joins each pinned node by a shortest path, nearest first (ties: lowest id). Pins that cannot be
   * reached are skipped.
   */
  pin(base: State, pins: readonly number[]): State {
    let state = base;
    const left = new Set(pins);
    for (const m of state.members) left.delete(m);
    while (left.size > 0) {
      this.setMarks(state.members, 1);
      this.spread(state.members, ANY, Number.MAX_SAFE_INTEGER);
      let target = -1;
      for (const at of [...left].sort((a, b) => a - b)) {
        if (this.stamp[at] !== this.epoch) continue;
        if (target === -1 || (this.dist[at] as number) < (this.dist[target] as number)) target = at;
      }
      const path = target === -1 ? [] : this.pathTo(target);
      this.setMarks(state.members, 0);
      if (target === -1) break;
      state = this.extend(state, path);
      for (const at of path) left.delete(at);
    }
    return state;
  }

  /** What stays joined to a root when `cut` is taken out of `members` (marked). */
  private cutOff(members: Int32Array, cut: number): number[] {
    const { start, adj, root } = this.g;
    const epoch = this.nextEpoch();
    let tail = 0;
    for (const m of members) {
      if (root[m] && m !== cut) {
        this.stamp[m] = epoch;
        this.queue[tail++] = m;
      }
    }
    for (let head = 0; head < tail; head++) {
      const u = this.queue[head] as number;
      for (let e = start[u] as number, end = start[u + 1] as number; e < end; e++) {
        const w = adj[e] as number;
        if (w === cut || !this.mark[w] || this.stamp[w] === epoch) continue;
        this.stamp[w] = epoch;
        this.queue[tail++] = w;
      }
    }
    const lost: number[] = [];
    for (const m of members) if (this.stamp[m] !== epoch) lost.push(m);
    return lost;
  }

  /**
   * Local improvement: take out a leaf or small branch of the pass, regrow as many points greedily,
   * keep it if strictly better. First improvement in id order, until none or MAX_SWAPS.
   */
  improve(state: State, pass: number, locked: Uint8Array, effort: number): State {
    const { kind, root, value } = this.g;
    let current = state;
    for (let swaps = 0; swaps < MAX_SWAPS; swaps++) {
      let better: State | null = null;
      const tried = new Set<string>();
      for (const v of current.members) {
        if (root[v] || locked[v] || ((kind[v] as number) & pass) === 0) continue;
        this.setMarks(current.members, 1);
        const lost = this.cutOff(current.members, v);
        this.setMarks(current.members, 0);
        if (
          lost.length > MAX_BRANCH ||
          lost.some((at) => locked[at] || root[at] || ((kind[at] as number) & pass) === 0)
        ) {
          continue;
        }
        const name = lost.join(",");
        if (tried.has(name)) continue;
        tried.add(name);
        const gone = new Set(lost);
        let score = current.score;
        for (const at of lost) score -= value[at] as number;
        const rest = makeState(
          current.members.filter((m) => !gone.has(m)),
          score,
        );
        const regrown = this.grow(rest, pass, lost.length, effort);
        if (
          regrown.members.length === current.members.length &&
          regrown.score > current.score + EPS
        ) {
          better = regrown;
          break;
        }
      }
      if (!better) break;
      current = better;
    }
    return current;
  }

  /** The members in an order where each follows a neighbour: breadth-first from the roots. */
  order(members: Int32Array): number[] {
    const { start, adj, root, ids } = this.g;
    this.setMarks(members, 1);
    const epoch = this.nextEpoch();
    let tail = 0;
    for (const m of members) {
      if (root[m]) {
        this.stamp[m] = epoch;
        this.queue[tail++] = m;
      }
    }
    for (let head = 0; head < tail; head++) {
      const u = this.queue[head] as number;
      for (let e = start[u] as number, end = start[u + 1] as number; e < end; e++) {
        const w = adj[e] as number;
        if (!this.mark[w] || this.stamp[w] === epoch) continue;
        this.stamp[w] = epoch;
        this.queue[tail++] = w;
      }
    }
    this.setMarks(members, 0);
    return Array.from(this.queue.subarray(0, tail), (at) => ids[at] as number);
  }
}

/** Drops repeats of the same set, then keeps the `count` best. */
function distinctBest(states: readonly State[], count: number): State[] {
  const byHash = new Map<number, State[]>();
  const distinct: State[] = [];
  for (const state of states) {
    const same = byHash.get(state.hash) ?? [];
    if (same.some((other) => sameMembers(other.members, state.members))) continue;
    same.push(state);
    byHash.set(state.hash, same);
    distinct.push(state);
  }
  return distinct.sort(byScore).slice(0, count);
}

/** NaN or negative is 0; Infinity stays, and is clamped to what the pass can take. */
const points = (budget: number) =>
  Number.isNaN(budget) ? 0 : Math.max(0, Number.isFinite(budget) ? Math.floor(budget) : budget);

/** A strong connected set of nodes for the objective within the budget. See the file header. */
export function optimizeTree(input: OptimizeInput): OptimizeResult {
  const g = buildGraph(input);
  const search = new Search(g);
  const raw = input.effort ?? DEFAULT_EFFORT;
  const effort = Number.isFinite(raw)
    ? Math.min(MAX_EFFORT, Math.max(1, Math.floor(raw)))
    : DEFAULT_EFFORT;

  const roots = [...new Set(input.roots.flatMap((id) => g.indexOf.get(id) ?? []))].sort(
    (a, b) => a - b,
  );
  let rootScore = 0;
  for (const at of roots) rootScore += g.value[at] as number;
  const pins = (input.pinned ?? [])
    .flatMap((id) => g.indexOf.get(id) ?? [])
    .filter((at) => !g.root[at] && g.kind[at] !== 0);

  let state = makeState(Int32Array.from(roots), rootScore);
  if (roots.length > 0) state = search.pin(state, pins);
  const locked = new Uint8Array(g.n);
  for (const at of pins) locked[at] = 1;

  const spent = (pass: number) => {
    let count = 0;
    for (const at of state.members) if (!g.root[at] && g.kind[at] === pass) count++;
    return count;
  };
  for (const [pass, budget] of [
    [MAIN, points(input.budget.main)],
    [ASCENDANCY, points(input.budget.ascendancy)],
  ] as const) {
    // Never more than the pass has nodes left to take, so a huge budget costs nothing extra.
    let open = 0;
    for (let at = 0; at < g.n; at++) if (g.kind[at] === pass && !g.root[at]) open++;
    const left = Math.min(budget, open) - spent(pass);
    if (left <= 0 || roots.length === 0) continue;
    // The greedy line improved with refill width 1 is exactly what effort 1 returns; the beam's
    // best finished sets are improved with a wider refill. The best of all wins.
    const from = state;
    const improved = search
      .growAll(from, pass, left, 1)
      .map((s) => search.improve(s, pass, locked, 1));
    if (effort > 1) {
      const beam = search.growAll(from, pass, left, effort).slice(0, IMPROVE_TOP);
      const refill = Math.min(effort, REFILL_EFFORT);
      for (const s of beam) improved.push(search.improve(s, pass, locked, refill));
    }
    state = improved.reduce((best, s) =>
      s.members.length > best.members.length ||
      (s.members.length === best.members.length && byScore(s, best) < 0)
        ? s
        : best,
    );
  }

  const allocated = search.order(state.members);
  return {
    allocated,
    score: scoreAllocation(input.nodes, allocated, input.objective),
    main: spent(MAIN),
    ascendancy: spent(ASCENDANCY),
  };
}
