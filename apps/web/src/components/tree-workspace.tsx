"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { searchNodes, type SearchKind } from "@/lib/tree-search";
import {
  buildGraph,
  notAllocatableBecause,
  pathTo,
  pointsUsed,
  release,
  setupFor,
} from "@/lib/tree-allocation";
import { compareTallies, tally, type Objective } from "@poe2/engine";
import { Changes, TreeStats } from "./tree-stats";
import type { Optimize, Search } from "@/lib/optimize-client";
import { DEFAULT_BUDGET, OptimizePanel, type Run } from "./optimize-panel";
import { sanitize, useTreePlan, type PlanState } from "@/lib/use-tree-plan";
import type { Character } from "@/lib/character-store";
import type { Planner } from "@/lib/planner-store";
import { THEMES } from "@/lib/node-theme";
import { layoutTree } from "@/lib/tree-layout";
import { Panel } from "./panel";
import { TreeCanvas } from "./tree-canvas";

const KIND_LABEL: Record<SearchKind, string> = {
  keystone: "Keystone",
  notable: "Notable",
  mastery: "Mastery",
  socket: "Jewel socket",
  "ascendancy-start": "Ascendancy start",
  small: "Small",
};
const CHIPS: SearchKind[] = ["keystone", "notable", "mastery", "socket", "small"];
const MAX_LISTED = 50;

export type Tab =
  | { kind: "character"; character: Character }
  | { kind: "planner"; planner: Planner; onChange(planner: Planner): void };

/** One tab's map, search and numbers: the character as imported, or a planner that can be edited. */
export function TreeWorkspace({
  tree,
  tab,
  tabBar,
  character,
  optimize,
  memory,
}: {
  tree: PassiveTree;
  tab: Tab;
  /** The tabs, drawn right above the map. */
  tabBar: React.ReactNode;
  /** The imported character, if any: planners can copy it and compare with it. */
  character: Character | null;
  optimize: Optimize;
  /** What outlives a tab that is not being looked at. */
  memory: { plans: Map<string, PlanState>; pins: Map<string, ReadonlySet<number>> };
}) {
  const readOnly = tab.kind === "character";
  const tabId = tab.kind === "character" ? "tab-character" : `tab-planner-${tab.planner.id}`;
  const [query, setQuery] = useState("");
  const [kinds, setKinds] = useState<SearchKind[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ id: number; seq: number } | null>(null);
  const pinKey = tab.kind === "character" ? "character" : String(tab.planner.id);
  const [pinned, setPinned] = useState<ReadonlySet<number>>(
    () => memory.pins.get(pinKey) ?? new Set(),
  );
  useEffect(() => {
    memory.pins.set(pinKey, pinned);
  }, [memory, pinKey, pinned]);
  const [search, setSearch] = useState<Search | null>(null);
  const [last, setLast] = useState<Run | null>(null);
  const [noticeState, setNoticeState] = useState({ text: "", n: 0 });
  // A new number each time, so a message that repeats is announced again.
  const setNotice = (text: string) => setNoticeState((was) => ({ text, n: was.n + 1 }));
  const searchId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  // After a result is picked, move to the node's text: the page order puts it before the list.
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);

  const characterIds = useMemo(() => character?.build.passiveNodeIds ?? [], [character]);
  const characterSet = useMemo(() => new Set(characterIds), [characterIds]);
  const graph = useMemo(() => buildGraph(tree.nodes), [tree]);
  const byId = useMemo(() => new Map(tree.nodes.map((n) => [n.id, n])), [tree]);
  const className =
    tab.kind === "character" ? tab.character.build.className : tab.planner.className || null;
  const ascendancyName =
    tab.kind === "character"
      ? (tab.character.build.ascendancy ?? null)
      : tab.planner.ascendancy || null;
  const setup = useMemo(
    () => setupFor(tree, className, ascendancyName),
    [tree, className, ascendancyName],
  );
  const empty = useMemo(() => [] as number[], []);
  const plan = useTreePlan({
    graph,
    setup: readOnly ? null : setup,
    base: empty,
    planKey:
      tab.kind === "character" ? "character" : `planner:${tab.planner.id}:${className ?? ""}`,
    limit: DEFAULT_BUDGET,
    memory: memory.plans,
  });
  // The character's tab reads the character itself, so a newer build from PoB2 shows at once.
  const allocated = useMemo(
    () =>
      readOnly
        ? new Set([...characterIds.filter((id) => graph.has(id)), ...(setup?.roots ?? [])])
        : plan.allocated,
    [readOnly, characterIds, graph, plan.allocated, setup],
  );
  const points = useMemo(
    () => (setup ? pointsUsed(graph, allocated, setup) : { main: 0, ascendancy: 0 }),
    [graph, allocated, setup],
  );
  // What is drawn: the main tree, with the chosen ascendancy moved into the middle.
  const layout = useMemo(
    () => layoutTree(tree.nodes, setup?.ascendancy ?? null),
    [tree, setup?.ascendancy],
  );
  const planRef = useRef(plan);
  const runToken = useRef(0);
  const searchRef = useRef<Search | null>(null);
  useEffect(() => {
    planRef.current = plan;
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
  const rows = useMemo(() => tally(statsOf(byId, allocated)), [byId, allocated]);
  const characterRows = useMemo(() => tally(statsOf(byId, characterSet)), [byId, characterSet]);
  const changed = useMemo(() => compareTallies(rows, characterRows), [rows, characterRows]);
  const comparable =
    !readOnly && character !== null && character.build.className === className && setup !== null;
  const previewAdd = useMemo(() => {
    if (readOnly || !setup || hoveredId === null || allocated.has(hoveredId)) return undefined;
    return new Set(pathTo(graph, allocated, setup, hoveredId) ?? []);
  }, [readOnly, graph, setup, allocated, hoveredId]);
  const previewCut = useMemo(() => {
    if (readOnly || !setup || hoveredId === null || !allocated.has(hoveredId)) return undefined;
    return new Set(release(graph, allocated, setup, hoveredId).removed);
  }, [readOnly, graph, setup, allocated, hoveredId]);

  // What clicking the hovered node would do to the numbers.
  // The hovered node, or the selected one, so it works from the keyboard too.
  const previewId = hoveredId ?? selectedId;
  const preview = useMemo(() => {
    if (readOnly || !setup || previewId === null) return null;
    const add = allocated.has(previewId) ? [] : (pathTo(graph, allocated, setup, previewId) ?? []);
    const cut = allocated.has(previewId) ? release(graph, allocated, setup, previewId).removed : [];
    if (add.length === 0 && cut.length === 0) return null;
    const after = new Set([...allocated, ...add]);
    for (const id of cut) after.delete(id);
    return compareTallies(tally(statsOf(byId, after)), rows);
  }, [readOnly, byId, graph, setup, allocated, previewId, rows]);

  // Only nodes that are still allocated stay kept.
  const kept = useMemo(
    () => new Set([...pinned].filter((id) => allocated.has(id))),
    [pinned, allocated],
  );
  const statKeys = useMemo(
    () =>
      tally(
        statsOf(
          byId,
          tree.nodes.map((n) => n.id),
        ),
      ).map((row) => row.key),
    [tree, byId],
  );

  // Only stats with a number can be weighed.
  const weighable = useMemo(
    () => statKeys.filter((key) => key.includes("#") && !/to any Attribute/.test(key)),
    [statKeys],
  );

  const fill = (objective: Objective, budget: { main: number; ascendancy: number }) => {
    if (!setup) return;
    const started = performance.now();
    const run = optimize({
      nodes: tree.nodes,
      roots: setup.roots,
      classIndex: setup.classIndex,
      ascendancy: setup.ascendancy,
      objective,
      budget,
      pinned: [...kept],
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

  /** Clicking a node allocates the path to it, or removes it and what it cuts off. */
  const toggle = (id: number) => {
    if (readOnly) return;
    if (allocated.has(id)) {
      const { removed } = plan.release(id);
      setNotice(
        removed.length === 0
          ? "This node is where your tree starts, so it stays."
          : `Removed ${count(removed.length, "node")}, refunding ${refundText(graph, removed)}.`,
      );
      return;
    }
    const result = plan.allocate(id);
    setNotice(result.ok ? `Allocated ${count(result.added.length, "node")}.` : result.reason);
  };
  const found = useMemo(() => searchNodes(layout.nodes, query, kinds), [layout, query, kinds]);
  const matches = useMemo(
    () => (query.trim() ? new Set(found.map((n) => n.id)) : null),
    [found, query],
  );
  const bounds = useMemo(() => boundsOf(layout.nodes), [layout]);
  const classChoice = tree.classes.find((c) => c.name === className);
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
    const { className: own, ascendancy } = character.build;
    const target = setupFor(tree, own, ascendancy ?? null);
    const fits = target
      ? sanitize(graph, target, new Set([...characterIds, ...target.roots]), new Set())
      : new Set<number>();
    const left = characterIds.filter((id) => !fits.has(id)).length;
    plan.replaceFor(`planner:${tab.planner.id}:${own}`, [...fits]);
    tab.onChange({ ...tab.planner, className: own, ascendancy: ascendancy ?? "" });
    setNotice(
      left === 0
        ? "Copied your character into this planner."
        : `Copied your character into this planner, leaving out ${count(left, "node")} a planner cannot hold.`,
    );
  };

  const overLimit = (id: number) =>
    setup && !allocated.has(id) ? plan.refusal(pathTo(graph, allocated, setup, id) ?? []) : null;

  const hovered = hoveredId === null ? undefined : byId.get(hoveredId);
  const tooltip = hovered && (
    <>
      <p className="font-semibold text-gold">{hovered.name || "Unnamed node"}</p>
      <p className="text-muted">{KIND_LABEL[hovered.kind]}</p>
      {hovered.stats.map((line, at) => (
        <p key={at}>{line}</p>
      ))}
      {preview && !overLimit(hovered.id) && (
        <div className="mt-2 border-t border-line pt-2">
          <p className="font-semibold">
            Tree stats if you {allocated.has(hovered.id) ? "remove" : "allocate"}
          </p>
          <Changes rows={preview.slice(0, TIP_CHANGES)} label="Tree stats after the click" />
          {preview.length > TIP_CHANGES && (
            <p className="text-muted">
              and {preview.length - TIP_CHANGES} more, in the stats panel
            </p>
          )}
        </div>
      )}
      <p className="mt-2 text-muted">
        {readOnly || !setup
          ? readOnly
            ? allocated.has(hovered.id)
              ? "Your character has this."
              : "Your character does not have this."
            : "Choose a class to allocate nodes."
          : allocated.has(hovered.id)
            ? setup.roots.includes(hovered.id)
              ? "Your tree starts here."
              : `Click to remove (refunds ${refundText(graph, [...(previewCut ?? [])])}).`
            : overLimit(hovered.id)
              ? overLimit(hovered.id)
              : previewAdd?.size
                ? `Click to allocate (${count(previewAdd.size, "point")}).`
                : "Nothing you have allocated leads here."}
      </p>
    </>
  );

  const choose = (change: Partial<Planner>) => {
    if (tab.kind === "planner") tab.onChange({ ...tab.planner, ...change });
  };
  const centre = (
    <div className="flex w-max items-end gap-2 border border-line bg-surface/95 p-1 text-xs">
      {tab.kind === "character" ? (
        <p className="px-2 py-1 text-sm">
          {className ?? "Unknown class"}
          {ascendancyName ? ` · ${ascendancyName}` : " · no ascendancy"}
        </p>
      ) : (
        <>
          <label className="flex flex-col">
            Class
            <select
              className="w-32 border border-line bg-background p-1 text-sm"
              value={tab.planner.className}
              onChange={(event) => choose({ className: event.target.value, ascendancy: "" })}
            >
              <option value="">Pick one</option>
              {tree.classes.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col">
            Ascendancy
            <select
              className="w-40 border border-line bg-background p-1 text-sm"
              value={tab.planner.ascendancy}
              disabled={ascendancies.length === 0}
              onChange={(event) => choose({ ascendancy: event.target.value })}
            >
              <option value="">None</option>
              {ascendancies.map((a) => (
                <option key={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
          {tab.planner.ascendancy && (
            <button
              type="button"
              className="border border-line p-1 text-sm hover:border-gold"
              aria-label="Remove ascendancy"
              onClick={() => choose({ ascendancy: "" })}
            >
              Remove
            </button>
          )}
        </>
      )}
    </div>
  );

  const shown = byId.get(selectedId ?? hoveredId ?? -1);
  const listed = found.slice(0, MAX_LISTED);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor={searchId} className="font-semibold">
          Search the tree
        </label>
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="For example: maximum life, lightning damage, Zealot's Oath"
          className="w-full border border-line bg-background p-2"
        />
        <div role="group" aria-label="Kinds of node" className="flex flex-wrap gap-2">
          {CHIPS.map((kind) => {
            const on = kinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                className={`btn btn-quiet ${on ? "border-gold text-gold" : ""}`}
                onClick={() => setKinds(on ? kinds.filter((k) => k !== kind) : [...kinds, kind])}
              >
                {on && <span aria-hidden>✓ </span>}
                {KIND_LABEL[kind]}
              </button>
            );
          })}
        </div>
        <p role="status" className="text-sm text-muted">
          {matches === null
            ? "Type to light up matching nodes."
            : found.length === 0
              ? classChoice && !setup?.ascendancy
                ? "No matches. Ascendancy nodes are searched once you choose an ascendancy."
                : "No matches"
              : `${found.length} ${found.length === 1 ? "match" : "matches"}${found.length > MAX_LISTED ? `, the first ${MAX_LISTED} listed` : ""}`}
        </p>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col">
          {tabBar}
          <div id="tree-panel" role="tabpanel" aria-labelledby={tabId}>
            <TreeCanvas
              nodes={layout.nodes}
              bounds={bounds}
              allocated={allocated}
              matches={matches}
              selectedId={selectedId}
              hoveredId={hoveredId}
              focus={focus}
              start={MIDDLE}
              tooltip={tooltip}
              centre={{ y: layout.top, content: centre }}
              onHover={setHoveredId}
              previewAdd={previewAdd}
              previewCut={previewCut}
              pinned={kept}
              onSelect={(id) => {
                setSelectedId(id);
                if (id !== null) toggle(id);
              }}
            />
          </div>

          <ul aria-label="Node colours" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {Object.values(THEMES).map((theme) => (
              <li key={theme.label} className="flex items-center gap-1">
                <span
                  aria-hidden
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ background: theme.colour }}
                />
                {theme.label}
              </li>
            ))}
          </ul>
        </div>
        {/* From the top of the tabs to the foot of a 65vh map. */}
        <div className="lg:max-h-[calc(65vh+2.75rem)] lg:overflow-y-auto">
          <TreeStats
            rows={rows}
            changed={comparable ? changed : []}
            preview={previewId !== null && overLimit(previewId) ? null : preview}
          />
        </div>
      </div>

      <p data-testid="plan-summary" className="font-semibold">
        {setup
          ? readOnly
            ? `Your character: ${points.main} points, ${points.ascendancy} ascendancy points.`
            : `${points.main} of ${DEFAULT_BUDGET.main} points · ${points.ascendancy} of ${DEFAULT_BUDGET.ascendancy} ascendancy points${points.main > DEFAULT_BUDGET.main ? ` · ${points.main - DEFAULT_BUDGET.main} over the limit` : ""}`
          : readOnly
            ? "This build's class is not on the tree."
            : "Choose a class in the middle of the tree to start."}
      </p>
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-quiet"
            disabled={!plan.canUndo}
            onClick={() => {
              plan.undo();
              setLast(null);
              setNotice("Undid the last change.");
            }}
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={!setup}
            onClick={() => {
              plan.reset();
              setNotice("Plan cleared.");
            }}
          >
            Clear plan
          </button>
          {character?.build.className && (
            <button type="button" className="btn btn-quiet" onClick={copyCharacter}>
              Start from my character
            </button>
          )}
        </div>
      )}
      <p data-testid="plan-notice" role="status" aria-live="polite" className="text-sm text-muted">
        <span key={noticeState.n}>{noticeState.text}</span>
      </p>

      {!readOnly && (
        <OptimizePanel
          keys={weighable}
          hasAscendancy={Boolean(setup?.ascendancy)}
          busy={search !== null}
          disabled={!setup}
          last={last}
          onFill={fill}
          onCancel={() => search?.cancel()}
        />
      )}

      <section aria-label="Selected node">
        <Panel>
          {shown ? (
            <>
              <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold text-gold">
                {shown.name || "Unnamed node"}
              </h2>
              <p className="mb-2 text-sm text-muted">
                <span>{KIND_LABEL[shown.kind]}</span>
                {shown.ascendancy ? ` · Ascendancy ${shown.ascendancy}` : ""}
                {setup ? ` · ${allocated.has(shown.id) ? "Allocated" : "Not allocated"}` : ""}
              </p>
              {shown.stats.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {shown.stats.map((line, at) => (
                    <li key={at}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">No effect text.</p>
              )}
              {setup && !readOnly && (
                <NodeActions
                  reason={notAllocatableBecause(graph, setup, shown.id) ?? overLimit(shown.id)}
                  allocated={allocated.has(shown.id)}
                  isRoot={setup.roots.includes(shown.id)}
                  add={pathTo(graph, allocated, setup, shown.id)?.length ?? null}
                  refund={refundText(graph, release(graph, allocated, setup, shown.id).removed)}
                  onAllocate={() => toggle(shown.id)}
                  onRemove={() => toggle(shown.id)}
                  kept={kept.has(shown.id)}
                  onKeep={() =>
                    setPinned((was) => {
                      const next = new Set(was);
                      if (next.has(shown.id)) next.delete(shown.id);
                      else next.add(shown.id);
                      return next;
                    })
                  }
                />
              )}
            </>
          ) : (
            <p className="text-muted">
              Click or hover a node, or pick a search result, to read it.
            </p>
          )}
        </Panel>
      </section>

      {listed.length > 0 && (
        <ul aria-label="Search results" className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {listed.map((node) => (
            <li key={node.id}>
              <button
                type="button"
                className="w-full border border-line p-2 text-left hover:border-gold"
                onClick={() => {
                  setSelectedId(node.id);
                  setFocus((was) => ({ id: node.id, seq: (was?.seq ?? 0) + 1 }));
                }}
              >
                {node.name || "Unnamed node"}
                <span className="ml-2 text-sm text-muted">{KIND_LABEL[node.kind]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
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

/** The buttons for the same action as a click, which keyboard and touch users can reach. */
function NodeActions(props: {
  reason: string | null;
  allocated: boolean;
  isRoot: boolean;
  add: number | null;
  refund: string;
  onAllocate(): void;
  onRemove(): void;
  kept: boolean;
  onKeep(): void;
}) {
  if (props.reason) return <p className="mt-2 text-sm text-muted">{props.reason}</p>;
  if (props.isRoot) return <p className="mt-2 text-sm text-muted">Your tree starts here.</p>;
  if (props.allocated) {
    return (
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn btn-quiet" onClick={props.onRemove}>
          Remove (refunds {props.refund})
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          aria-pressed={props.kept}
          onClick={props.onKeep}
        >
          {props.kept ? "Keeping this node when filling" : "Keep this node when filling"}
        </button>
      </div>
    );
  }
  if (props.add === null) {
    return (
      <p className="mt-2 text-sm text-muted">Nothing you have allocated leads to this node.</p>
    );
  }
  return (
    <button type="button" className="btn btn-quiet mt-2" onClick={props.onAllocate}>
      Allocate ({count(props.add, "point")})
    </button>
  );
}
