"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { compareTallies, tally, type Objective } from "@poe2/engine";
import type { Character } from "@/lib/character-store";
import { nodesFor } from "@/lib/class-tree";
import { gearLines } from "@/lib/gear-lines";
import { gearByStat, nodesByStat } from "@/lib/stat-sources";
import type { Optimize, Search } from "@/lib/optimize-client";
import { planKeyOf, type Planner } from "@/lib/planner-store";
import {
  buildGraph,
  missingUnlocks,
  notAllocatableBecause,
  pathTo,
  release,
  setupFor,
} from "@/lib/tree-allocation";
import { showClass } from "@/lib/backdrop";
import { tintsOf, toggleStatLock, type StatLock } from "@/lib/stat-locks";
import { portraitSheet, useTreeArt } from "@/lib/tree-art";
import { layoutTree } from "@/lib/tree-layout";
import { countByTerm, searchNodes, termsOf, type SearchKind } from "@/lib/tree-search";
import { sanitize, useTreePlan, type PlanState } from "@/lib/use-tree-plan";
import { DEFAULT_BUDGET, OptimizePanel, type Run } from "./optimize-panel";
import { TreeCanvas } from "./tree-canvas";
import { Changes, TreeStats } from "./tree-stats";

const KIND_LABEL: Record<SearchKind, string> = {
  keystone: "Keystone",
  notable: "Notable",
  mastery: "Mastery",
  socket: "Jewel socket",
  "ascendancy-start": "Ascendancy start",
  small: "Small",
};

export type Tab =
  | { kind: "character"; character: Character }
  | { kind: "planner"; planner: Planner; onChange(planner: Planner): void };

/** Plans and their undo steps, for the tabs that are not being looked at. */
export type Memory = Map<string, PlanState>;

/** A tree as it is now, for saving as a tab of its own. */
export interface Snapshot {
  /** What to suggest calling it. */
  name: string;
  className: string;
  ascendancy: string;
  nodes: number[];
  locked: number[];
  /** How many nodes a tab cannot hold: a character may have some that nothing joins to its start. */
  left: number;
}

const NO_IDS: number[] = [];

/**
 * One tab's map, search and numbers. The character's tab starts from the character as imported and
 * can be tried out like any other: the character itself is never changed.
 */
export function TreeWorkspace({
  tree,
  tab,
  tabBar,
  character,
  optimize,
  plans,
  withGear,
  onWithGear,
  onSaveAs,
  onNewTab,
}: {
  tree: PassiveTree;
  tab: Tab;
  /** The tabs, drawn right above the map. */
  tabBar: React.ReactNode;
  /** The imported character, if any: planners can copy it and compare with it. */
  character: Character | null;
  optimize: Optimize;
  plans: Memory;
  /** Whether the numbers include the character's gear; one choice for all tabs. */
  withGear: boolean;
  onWithGear(on: boolean): void;
  /**
   * Asks for a name and makes a tab of this tree, as it is when the name is confirmed. Null when
   * there is no room for another.
   */
  onSaveAs: ((take: () => Snapshot) => void) | null;
  /** Starts an empty tab, for any class; null when there is no room. */
  onNewTab: (() => void) | null;
}) {
  const own = tab.kind === "character";
  const tabId = own ? "tab-character" : `tab-planner-${tab.planner.id}`;
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ id: number; seq: number } | null>(null);
  /** Which match was gone to last, by its place in the list; -1 before the first. */
  const [at, setAt] = useState(-1);
  const [filling, setFilling] = useState(false);
  const [search, setSearch] = useState<Search | null>(null);
  const [last, setLast] = useState<Run | null>(null);
  const [noticeState, setNoticeState] = useState({ text: "", n: 0 });
  // A new number each time, so a message that repeats is announced again.
  const setNotice = (text: string) => setNoticeState((was) => ({ text, n: was.n + 1 }));
  const id = useId();

  const className = own ? tab.character.build.className : tab.planner.className || null;
  const ascendancyName = own
    ? (tab.character.build.ascendancy ?? null)
    : tab.planner.ascendancy || null;
  const characterIds = useMemo(() => character?.build.passiveNodeIds ?? NO_IDS, [character]);
  const nodes = useMemo(() => nodesFor(tree, className), [tree, className]);
  const graph = useMemo(() => buildGraph(nodes), [nodes]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const setup = useMemo(
    () => setupFor(tree, className, ascendancyName),
    [tree, className, ascendancyName],
  );
  const plan = useTreePlan({
    graph,
    setup,
    base: own ? characterIds : NO_IDS,
    planKey: own ? `character:${className ?? ""}` : planKeyOf(tab.planner.id, className ?? ""),
    limit: DEFAULT_BUDGET,
    memory: plans,
  });
  const { allocated, points, locked, detached } = plan;
  // What is drawn: the main tree, with the chosen ascendancy moved into the middle.
  const classChoice = tree.classes.find((c) => c.name === className);
  const ascendancyAt = classChoice?.ascendancies.findIndex((a) => a.id === setup?.ascendancy) ?? -1;
  const offset = classChoice?.ascendancies[ascendancyAt]?.offset;
  const layout = useMemo(
    () => layoutTree(nodes, setup?.ascendancy ?? null, offset),
    [nodes, setup?.ascendancy, offset],
  );
  const bounds = useMemo(() => boundsOf(layout.nodes), [layout]);
  const art = useTreeArt(className);
  const portrait = useMemo(() => {
    const start = setup && byId.get(setup.roots[0] as number);
    if (!start || !className) return null;
    // The first picture is the class's own; those after it, its ascendancies in order.
    const name = `Class${ascendancyAt + 1}`;
    const angle = Math.atan2(start.y, start.x) + Math.PI / 2;
    return { sheet: portraitSheet(className), name, angle };
  }, [setup, byId, className, ascendancyAt]);

  // The other pages show the same portrait behind them.
  useEffect(() => {
    if (className) showClass({ className, picture: ascendancyAt + 1 });
  }, [className, ascendancyAt]);

  const snapshot = (): Snapshot => {
    const kept = sanitize(graph, setup, allocated, new Set(), locked);
    return {
      name: own ? `${className} ${points.main} points` : `${tab.planner.name ?? className} copy`,
      className: className ?? "",
      ascendancy: ascendancyName ?? "",
      nodes: [...kept],
      locked: [...locked].filter((node) => kept.has(node)),
      left: allocated.size - kept.size,
    };
  };
  const takeRef = useRef(snapshot);
  const planRef = useRef(plan);
  const runToken = useRef(0);
  const searchRef = useRef<Search | null>(null);
  useEffect(() => {
    planRef.current = plan;
    takeRef.current = snapshot;
  });
  // Another class, ascendancy or character means a running search is for a plan that is gone;
  // leaving the page ends it too.
  const planFor = `${className ?? ""}|${ascendancyName ?? ""}`;
  useEffect(() => {
    return () => {
      // A counter, not a DOM node: the latest value is the one wanted here.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      runToken.current++;
      searchRef.current?.cancel();
      searchRef.current = null;
      setSearch(null);
      setLast(null);
    };
  }, [planFor]);

  const gear = useMemo(() => (character ? gearLines(character.build.equipped) : null), [character]);
  const extra = useMemo(() => (withGear && gear ? gear.lines : []), [withGear, gear]);
  const rows = useMemo(
    () => tally([...statsOf(byId, allocated), ...extra]),
    [byId, allocated, extra],
  );
  const comparable =
    character !== null && character.build.className === className && setup !== null;
  const changed = useMemo(
    () =>
      comparable ? compareTallies(rows, tally([...statsOf(byId, characterIds), ...extra])) : [],
    [comparable, rows, byId, characterIds, extra],
  );

  // Where stats come from: the one pointed at, and those locked to stay lit.
  const [hoveredStat, setHoveredStat] = useState<string | null>(null);
  const [statLocks, setStatLocks] = useState<readonly StatLock[]>([]);
  const [frame, setFrame] = useState<{ ids: readonly number[]; seq: number } | null>(null);
  const statNodes = useMemo(() => nodesByStat(layout.nodes), [layout]);
  const statGear = useMemo(
    () => (withGear && character ? gearByStat(character.build.equipped) : undefined),
    [withGear, character],
  );
  // Only while the panel still has them: a change to the plan can take a stat away.
  const textOf = useMemo(() => new Map(rows.map((row) => [row.key, row.text])), [rows]);
  const locks = useMemo(() => statLocks.filter((l) => textOf.has(l.key)), [statLocks, textOf]);
  const pointed = hoveredStat !== null && textOf.has(hoveredStat) ? hoveredStat : null;
  const dropStats = () => {
    setHoveredStat(null);
    setStatLocks([]);
  };
  const lit = useMemo(() => {
    const keys = new Set([...locks.map((l) => l.key), ...(pointed === null ? [] : [pointed])]);
    if (keys.size === 0) return null;
    const all = new Set([...keys].flatMap((key) => statNodes.get(key) ?? NO_IDS));
    return {
      all,
      giving: new Set([...all].filter((id) => allocated.has(id))),
      tints: locks.length > 0 ? tintsOf(locks, statNodes) : undefined,
      pointed:
        pointed === null || locks.some((l) => l.key === pointed)
          ? undefined
          : new Set(statNodes.get(pointed) ?? NO_IDS),
    };
  }, [locks, pointed, statNodes, allocated]);
  /** Locks a stat's nodes on the map, or lets go of them; `show` also moves the map there. */
  const lockStat = (key: string, show: boolean) => {
    // Those the panel does not have now, such as gear's under "Tree only", stay for when it does,
    // unless their colours are needed.
    const next = toggleStatLock(statLocks, key) ?? toggleStatLock(locks, key);
    if (!next) {
      return setNotice(`${locks.length} stats are locked, which is the most. Unlock one first.`);
    }
    setStatLocks(next);
    if (!next.some((l) => l.key === key)) return setNotice(`Unlocked "${textOf.get(key)}".`);
    const all = statNodes.get(key) ?? NO_IDS;
    const giving = all.filter((id) => allocated.has(id));
    if (show) setFrame((was) => ({ ids: giving, seq: (was?.seq ?? 0) + 1 }));
    const pieces = (statGear?.get(key) ?? []).map((entry) => entry.slot);
    const from = [...(giving.length > 0 ? [count(giving.length, "node")] : []), ...pieces];
    setNotice(
      `From ${from.join(", ")}. ${count(all.length - giving.length, "other node")} on the tree also ${all.length - giving.length === 1 ? "has" : "have"} it.`,
    );
  };

  // What clicking a node would do. The hovered node, or the selected one, so it works from the
  // keyboard too.
  const previewId = hoveredId ?? selectedId;
  const click = useMemo(() => {
    const none = { add: NO_IDS, cut: NO_IDS, heldFor: NO_IDS };
    if (!setup || previewId === null) return none;
    if (allocated.has(previewId) && !detached.has(previewId)) {
      const { removed, heldFor } = release(graph, allocated, setup, previewId, locked);
      return { ...none, cut: removed, heldFor };
    }
    return { ...none, add: pathTo(graph, allocated, setup, previewId) ?? NO_IDS };
  }, [graph, setup, allocated, detached, locked, previewId]);
  const overLimit = previewId === null ? null : plan.refusal(click.add);
  const previewAdd = useMemo(
    () => (hoveredId === null ? undefined : new Set(click.add)),
    [hoveredId, click],
  );
  const previewCut = useMemo(
    () => (hoveredId === null ? undefined : new Set(click.cut)),
    [hoveredId, click],
  );
  const preview = useMemo(() => {
    if (click.add.length === 0 && click.cut.length === 0) return null;
    const after = new Set([...allocated, ...click.add]);
    for (const node of click.cut) after.delete(node);
    return compareTallies(tally([...statsOf(byId, after), ...extra]), rows);
  }, [byId, allocated, click, extra, rows]);

  // Only stats with a number can be weighed.
  const weighable = useMemo(
    () =>
      tally(nodes.flatMap((n) => n.stats))
        .map((row) => row.key)
        .filter((key) => key.includes("#") && !/to any Attribute/.test(key)),
    [nodes],
  );

  const fill = (objective: Objective, budget: { main: number; ascendancy: number }) => {
    if (!setup) return;
    const started = performance.now();
    // What unlocks a locked node has to stay as well.
    const pins = new Set(locked);
    for (const id of pins) {
      for (const need of graph.get(id)?.unlock?.nodes ?? [])
        if (allocated.has(need)) pins.add(need);
    }
    // Only what the result may hold: no masteries, and only nodes whose unlocking node is sure to
    // stay, since the search does not know about unlocking.
    const usable = nodes.filter(
      (n) =>
        setup.roots.includes(n.id) ||
        (notAllocatableBecause(graph, setup, n.id) === null &&
          missingUnlocks(graph, pins, n.id).length === 0),
    );
    const has = new Set(usable.map((n) => n.id));
    const stuck = [...pins].find((id) => !has.has(id));
    if (stuck !== undefined) {
      const name = byId.get(stuck)?.name || "A node";
      return setNotice(`${name} is locked but cannot be joined to your start. Unlock it to fill.`);
    }
    const run = optimize({
      nodes: usable.map((n) => ({ ...n, links: n.links.filter((to) => has.has(to)) })),
      roots: setup.roots,
      classIndex: setup.classIndex,
      ascendancy: setup.ascendancy,
      objective,
      budget,
      pinned: [...pins],
    });
    const token = ++runToken.current;
    searchRef.current = run;
    setSearch(run);
    run.result.then(
      (result) => {
        // A newer run, a change of class or leaving the page makes this answer stale.
        if (token !== runToken.current) return;
        searchRef.current = null;
        setSearch(null);
        if (!result) return setNotice("The search was cancelled.");
        const filled = new Set(result.allocated);
        // Including what was locked while it searched.
        if ([...planRef.current.locked].some((id) => !filled.has(id))) {
          return setNotice(
            "Nothing was filled: the result would drop a locked node. Fill again, or allow more points.",
          );
        }
        // The latest plan, not the one from when Fill was clicked: edits made meanwhile are kept in undo.
        planRef.current.replace(result.allocated);
        setLast({
          main: result.main,
          ascendancy: result.ascendancy,
          score: result.score,
          ms: Math.round(performance.now() - started),
        });
        setNotice("Filled the tree.");
      },
      () => {
        if (token !== runToken.current) return;
        searchRef.current = null;
        setSearch(null);
        setNotice("The search failed. Try fewer points, or reload the page.");
      },
    );
  };

  /** What has to be allocated before this node, in words; null if nothing has. */
  const needs = (node: number): string | null => {
    if (!setup || (!allocated.has(node) && notAllocatableBecause(graph, setup, node))) return null;
    const names = missingUnlocks(graph, allocated, node).map((need) => byId.get(need)?.name);
    return names.length > 0 && names.every(Boolean)
      ? `First allocate ${names.join(" and ")}.`
      : null;
  };
  /** Why a node on the way to locked ones stays. */
  const held = (ids: readonly number[]) => {
    const name = byId.get(ids[0] as number)?.name || "A node";
    return ids.length > 1
      ? `${name} and ${ids.length - 1} more are locked and need this node. Unlock them, or allocate another way to them first.`
      : `${name} is locked and needs this node. Unlock it, or allocate another way to it first.`;
  };
  /** Clicking a node allocates the path to it, or removes it and what it cuts off. */
  const toggle = (node: number) => {
    if (!allocated.has(node) || detached.has(node)) {
      const result = plan.allocate(node);
      if (!result.ok) return setNotice(needs(node) ?? result.reason);
      return setNotice(
        allocated.has(node)
          ? `Joined the locked branch again (${count(result.added.length, "point")}).`
          : `Allocated ${count(result.added.length, "node")}.`,
      );
    }
    if (locked.has(node))
      return setNotice("This node is locked. Press L or right-click to unlock it.");
    const { removed, heldFor } = plan.release(node);
    if (heldFor.length > 0) return setNotice(held(heldFor));
    setNotice(
      removed.length === 0
        ? "This node is where your tree starts, so it stays."
        : `Removed ${count(removed.length, "node")}, refunding ${refundText(graph, removed)}.`,
    );
  };
  const lock = (node: number) => {
    const result = plan.toggleLock(node);
    if (!result.ok) return setNotice(needs(node) ?? result.reason);
    const name = byId.get(node)?.name || "the node";
    if (result.locked) {
      return setNotice(
        `Locked ${name}${result.added.length > 0 ? `, allocating ${count(result.added.length, "node")}` : ""}. It and its way to your start cannot be removed.`,
      );
    }
    setNotice(
      `Unlocked ${name}${result.removed.length > 0 ? `. Nothing led to it, so ${count(result.removed.length, "node")} went with it; Undo brings them back` : ""}.`,
    );
  };
  const undo = () => {
    if (!plan.canUndo) return;
    plan.undo();
    setLast(null);
    setNotice("Undid the last change.");
  };

  // L and Ctrl+Z work wherever the pointer is, except while typing.
  const keys = useRef<(event: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    keys.current = (event) => {
      const on = event.target;
      if (on instanceof HTMLElement && on.closest("input, select, textarea")) return;
      const key = event.key.toLowerCase();
      if (event.altKey || event.shiftKey || event.repeat) return;
      if (key === "z" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        undo();
      } else if (key === "l" && !event.ctrlKey && !event.metaKey) {
        // What the pointer is on, then what has the focus, then the node selected last.
        const focused = on instanceof HTMLElement ? on.dataset.stat : undefined;
        const stat = pointed ?? focused;
        if (hoveredId !== null) lock(hoveredId);
        else if (stat !== undefined) lockStat(stat, false);
        else if (previewId !== null) lock(previewId);
      }
    };
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  const found = useMemo(() => searchNodes(layout.nodes, query), [layout, query]);
  const terms = useMemo(() => countByTerm(found, query), [found, query]);
  const matches = useMemo(
    () => (termsOf(query).length > 0 ? new Set(found.map((n) => n.id)) : null),
    [found, query],
  );
  const current = at >= 0 ? found[at] : undefined;
  const goTo = (step: number) => {
    if (found.length === 0) return;
    const next = at < 0 && step < 0 ? found.length - 1 : (at + step + found.length) % found.length;
    const node = found[next];
    if (!node) return;
    setAt(next);
    setSelectedId(node.id);
    setFocus((was) => ({ id: node.id, seq: (was?.seq ?? 0) + 1 }));
  };

  // Only those the tree data has nodes for: choosing another would draw nothing.
  const ascendancies = useMemo(() => {
    const drawn = new Set(tree.nodes.map((n) => n.ascendancy));
    return (classChoice?.ascendancies ?? []).flatMap((a) =>
      a.name && drawn.has(a.id) ? [{ id: a.id, name: a.name }] : [],
    );
  }, [tree, classChoice]);

  /** Puts the character's own tree into this planner. */
  const copyCharacter = () => {
    if (tab.kind !== "planner" || !character?.build.className) return;
    const { className: theirs, ascendancy } = character.build;
    const target = setupFor(tree, theirs, ascendancy ?? null);
    const fits = target
      ? sanitize(graph, target, new Set([...characterIds, ...target.roots]), new Set())
      : new Set<number>();
    const left = characterIds.filter((node) => !fits.has(node)).length;
    plan.replaceFor(planKeyOf(tab.planner.id, theirs), [...fits]);
    tab.onChange({ ...tab.planner, className: theirs, ascendancy: ascendancy ?? "" });
    setNotice(
      left === 0
        ? "Copied your character into this planner."
        : `Copied your character into this planner, leaving out ${count(left, "node")} a planner cannot hold.`,
    );
  };

  const hovered = hoveredId === null ? undefined : byId.get(hoveredId);
  /** What a click on the hovered node does, or why it does nothing. */
  const hint = (node: number): string => {
    if (!setup) return "Choose a class to allocate nodes.";
    if (setup.roots.includes(node)) return "Your tree starts here.";
    if (detached.has(node)) {
      return (
        needs(node) ??
        overLimit ??
        (click.add.length > 0
          ? `Cut off from your start. Click to join it (${count(click.add.length, "point")}).`
          : "Cut off from your start.")
      );
    }
    if (locked.has(node)) return "Locked. Press L or right-click to unlock.";
    if (click.heldFor.length > 0) return held(click.heldFor);
    if (allocated.has(node)) {
      return `Click to remove (refunds ${refundText(graph, click.cut)}). L locks it.`;
    }
    const way = plan.wayTo(node);
    if (!way.ok) return needs(node) ?? way.reason;
    return `Click to allocate (${count(way.added.length, "point")}). L allocates and locks it.`;
  };
  const tooltip = hovered && (
    <>
      <p className="font-display font-semibold text-gold">{hovered.name || "Unnamed node"}</p>
      <p className="text-xs text-muted">{KIND_LABEL[hovered.kind]}</p>
      {hovered.stats.map((line, index) => (
        <p key={index}>{line}</p>
      ))}
      {preview && !overLimit && (
        <div className="mt-2 border-t border-line pt-2">
          <p className="font-semibold">
            Stats if you {click.cut.length > 0 ? "remove" : "allocate"}
          </p>
          <Changes rows={preview.slice(0, TIP_CHANGES)} label="Stats after the click" />
          {preview.length > TIP_CHANGES && (
            <p className="text-muted">
              and {preview.length - TIP_CHANGES} more, in the stats panel
            </p>
          )}
        </div>
      )}
      <p className="mt-2 text-muted">{hint(hovered.id)}</p>
    </>
  );

  const choose = (change: Partial<Planner>) => {
    if (tab.kind === "planner") tab.onChange({ ...tab.planner, ...change });
  };
  const over = Math.max(0, points.main - DEFAULT_BUDGET.main);
  const summary = (
    <p data-testid="plan-summary" className="px-1 text-sm font-semibold">
      {setup
        ? `${points.main} of ${DEFAULT_BUDGET.main} points · ${points.ascendancy} of ${DEFAULT_BUDGET.ascendancy} ascendancy${over > 0 ? ` · ${over} over the limit` : ""}`
        : own
          ? "This build's class is not on the tree."
          : "Choose a class to start."}
    </p>
  );
  const menu =
    "w-44 cursor-pointer border border-gold-deep bg-background p-1.5 text-base text-foreground hover:border-gold disabled:cursor-default disabled:opacity-50";
  const controls = (
    <div className="flex w-max max-w-[calc(100vw-4rem)] flex-col gap-1 border border-line bg-surface/90 p-2 text-xs">
      {tab.kind === "character" ? (
        <p className="px-1 text-sm">
          {className ?? "Unknown class"}
          {ascendancyName ? ` · ${ascendancyName}` : " · no ascendancy"}
          {tab.character.build.level ? ` · level ${tab.character.build.level}` : ""}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <label className="flex flex-col text-gold">
            Class
            <select
              className={menu}
              value={tab.planner.className}
              onChange={(event) => choose({ className: event.target.value, ascendancy: "" })}
            >
              <option value="">Pick a class…</option>
              {tree.classes.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-gold">
            Ascendancy
            <select
              className={menu}
              value={tab.planner.ascendancy}
              disabled={ascendancies.length === 0}
              onChange={(event) => choose({ ascendancy: event.target.value })}
            >
              <option value="">
                {className && ascendancies.length === 0 ? "None in the game yet" : "No ascendancy"}
              </option>
              {ascendancies.map((a) => (
                <option key={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {summary}
      {own && (
        <button
          type="button"
          id="plan-another"
          className="w-fit px-1 text-sm text-gold underline disabled:opacity-40"
          disabled={!onNewTab}
          onClick={() => onNewTab?.()}
        >
          Plan another class
        </button>
      )}
    </div>
  );

  const small =
    "border border-line bg-surface/90 px-2 py-1 text-sm text-gold hover:border-gold disabled:opacity-40";
  return (
    <div className="flex flex-col gap-2 [--map-height:calc(100dvh-10.5rem)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label htmlFor={`${id}-search`} className="sr-only">
          Search the tree
        </label>
        <input
          id={`${id}-search`}
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            // The map shows one thing at a time: what is searched for now.
            dropStats();
            setAt(-1);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            goTo(event.shiftKey ? -1 : 1);
          }}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search stats, separated by commas: maximum life, lightning damage"
          className="min-w-64 flex-1 border border-line bg-background p-2"
        />
        <p role="status" className="text-sm text-muted">
          {matches === null
            ? ""
            : found.length === 0
              ? setup && !setup.ascendancy
                ? "No matches. Ascendancy nodes are searched once you choose an ascendancy."
                : "No matches"
              : `${found.length} ${found.length === 1 ? "match" : "matches"}${terms.length > 1 ? ` (${terms.map((t) => `${t.term} ${t.count}`).join(", ")})` : ""}. Enter goes to the next.`}
          {current && (
            <span className="sr-only">
              {` ${at + 1} of ${found.length}: ${current.name}, ${KIND_LABEL[current.kind]}. ${current.stats.join(". ")}. ${previewId === current.id ? hint(current.id) : ""}`}
            </span>
          )}
        </p>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col">
          {tabBar}
          <div id="tree-panel" role="tabpanel" aria-labelledby={tabId}>
            <TreeCanvas
              nodes={layout.nodes}
              bounds={bounds}
              allocated={allocated}
              added={own ? plan.added : undefined}
              removed={own ? plan.removed : undefined}
              matches={lit?.all ?? matches}
              giving={lit?.giving}
              tints={lit?.tints}
              pointed={lit?.pointed}
              selectedId={selectedId}
              hoveredId={hoveredId}
              focus={focus}
              frame={frame}
              start={MIDDLE}
              tooltip={tooltip}
              controls={{ place: setup ? "corner" : "middle", content: controls }}
              onHover={setHoveredId}
              previewAdd={previewAdd}
              previewCut={previewCut}
              locked={locked}
              art={art}
              portrait={portrait}
              onSelect={(node) => {
                setSelectedId(node);
                if (node !== null) toggle(node);
              }}
              onLock={lock}
            >
              <div className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-col items-start gap-1">
                {detached.size > 0 && (
                  <p className="border border-danger bg-surface/95 px-2 py-1 text-sm">
                    A locked branch ({count(detached.size, "node")}) is cut off from your start.
                    Click it to join it the shortest way, or draw another way to it.
                  </p>
                )}
                {locks.length > 0 && (
                  <ul
                    aria-label="Locked stats"
                    className="pointer-events-auto flex max-h-20 max-w-full flex-col items-start gap-1 overflow-y-auto sm:max-h-56"
                  >
                    {locks.map(({ key, colour }) => (
                      <li key={key}>
                        <button
                          type="button"
                          className={`${small} flex max-w-72 items-center gap-2 text-left`}
                          aria-label={`Unlock ${textOf.get(key)}`}
                          title={textOf.get(key)}
                          onClick={(event) => {
                            // The button goes away: the focus moves to another one, or the map.
                            const list = event.currentTarget.closest("ul");
                            const at = locks.findIndex((l) => l.key === key);
                            const next = at + 1 < locks.length ? at + 1 : at - 1;
                            const to = next < 0 ? null : list?.querySelectorAll("button")[next];
                            (to ?? document.querySelector("canvas"))?.focus();
                            lockStat(key, false);
                          }}
                        >
                          <span
                            aria-hidden
                            className="size-3 shrink-0 rounded-full border-2"
                            style={{ borderColor: colour }}
                          />
                          <span className="truncate">{textOf.get(key)}</span>
                          <span aria-hidden>×</span>
                        </button>
                      </li>
                    ))}
                    {locks.length > 1 && (
                      <li>
                        <button
                          type="button"
                          className={small}
                          onClick={() => {
                            document.querySelector("canvas")?.focus();
                            dropStats();
                          }}
                        >
                          Unlock all stats
                        </button>
                      </li>
                    )}
                  </ul>
                )}
                <p
                  data-testid="plan-notice"
                  role="status"
                  aria-live="polite"
                  className={noticeState.text ? "bg-surface/90 px-2 py-1 text-sm" : "sr-only"}
                >
                  <span key={noticeState.n}>{noticeState.text}</span>
                </p>
                <div className="pointer-events-auto flex flex-wrap gap-1">
                  <button type="button" className={small} disabled={!plan.canUndo} onClick={undo}>
                    Undo
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={!setup}
                    onClick={() => {
                      plan.reset();
                      setNotice(own ? "Back to your character as it is." : "Plan cleared.");
                    }}
                  >
                    {own ? "Reset to my character" : "Clear plan"}
                  </button>
                  {!own && character?.build.className && (
                    <button type="button" className={small} onClick={copyCharacter}>
                      Start from my character
                    </button>
                  )}
                  <button
                    id="save-as-tab"
                    type="button"
                    className={small}
                    disabled={!setup || !onSaveAs}
                    title={
                      onSaveAs ? undefined : "Delete a build first: there is no room for another"
                    }
                    onClick={() => onSaveAs?.(() => takeRef.current())}
                  >
                    Save as a new tab
                  </button>
                </div>
              </div>
            </TreeCanvas>
          </div>
        </div>
        {/* As tall as the tabs and the map beside it. */}
        <div className="lg:max-h-[calc(var(--map-height)+2.5rem)] lg:overflow-y-auto">
          <TreeStats
            rows={rows}
            changed={changed}
            preview={overLimit ? null : preview}
            lit={pointed}
            locks={locks}
            sources={statGear}
            onPoint={setHoveredStat}
            onLock={lockStat}
            gear={gear ? { on: withGear, left: gear.left, onChange: onWithGear } : undefined}
          />
        </div>
      </div>

      <div>
        <button
          type="button"
          className="text-sm font-semibold text-gold hover:underline"
          aria-expanded={filling}
          aria-controls={`${id}-fill`}
          onClick={() => setFilling(!filling)}
        >
          <span aria-hidden>{filling ? "▾" : "▸"} </span>
          Fill the tree for me
        </button>
        <div id={`${id}-fill`} hidden={!filling} className="mt-2 max-w-3xl">
          <OptimizePanel
            keys={weighable}
            hasAscendancy={Boolean(setup?.ascendancy)}
            busy={search !== null}
            disabled={!setup}
            last={last}
            onFill={fill}
            onCancel={() => search?.cancel()}
          />
        </div>
      </div>
    </div>
  );
}

/** "3 points", or "3 points and 1 ascendancy point": the two are spent apart. */
function refundText(graph: ReturnType<typeof buildGraph>, ids: readonly number[]): string {
  const ascendancy = ids.filter((id) => graph.get(id)?.ascendancy).length;
  const main = ids.length - ascendancy;
  const parts = [
    ...(main > 0 || ascendancy === 0 ? [count(main, "point")] : []),
    ...(ascendancy > 0 ? [count(ascendancy, "ascendancy point")] : []),
  ];
  return parts.join(" and ");
}

/** The most stat changes the hover box lists. */
const TIP_CHANGES = 6;

/** Where every tab's map opens: the middle, with the class starts around it. */
const MIDDLE = { x: 0, y: 0 };

function boundsOf(nodes: readonly { x: number; y: number }[]) {
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}

const statsOf = (byId: ReadonlyMap<number, { stats: readonly string[] }>, ids: Iterable<number>) =>
  [...ids].flatMap((id) => byId.get(id)?.stats ?? []);

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
