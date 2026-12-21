"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { searchNodes, type SearchKind } from "@/lib/tree-search";
import {
  buildGraph,
  notAllocatableBecause,
  pathTo,
  release,
  setupFor,
} from "@/lib/tree-allocation";
import { compareTallies, tally, type Objective } from "@poe2/engine";
import { TreeStats } from "./tree-stats";
import { optimizeInWorker, type Optimize, type Search } from "@/lib/optimize-client";
import { OptimizePanel, type Run } from "./optimize-panel";
import { useTreePlan } from "@/lib/use-tree-plan";
import { useCharacter } from "./character-provider";
import { Panel } from "./panel";
import { TreeCanvas } from "./tree-canvas";

/** Must keep its identity between renders: a new function loads the tree again. */
type Loader = () => Promise<{ passiveTree: PassiveTree }>;

/** A chunk of its own: only this page downloads the tree. */
const loadFromData: Loader = () => import("@poe2/data/passive-tree");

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

/** The passive tree: a map to look around, and a search that lights up matching nodes. */
export function PassiveTreeViewer({
  loadTree = loadFromData,
  optimize = optimizeInWorker,
}: {
  loadTree?: Loader;
  optimize?: Optimize;
}) {
  const [tree, setTree] = useState<PassiveTree | null>(null);
  const [failed, setFailed] = useState(false);
  const { character } = useCharacter();
  const [query, setQuery] = useState("");
  const [kinds, setKinds] = useState<SearchKind[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ id: number; seq: number } | null>(null);
  const [chosenClass, setChosenClass] = useState("");
  const [chosenAscendancy, setChosenAscendancy] = useState("");
  const [pinned, setPinned] = useState<ReadonlySet<number>>(new Set());
  const [search, setSearch] = useState<Search | null>(null);
  const [last, setLast] = useState<Run | null>(null);
  const [noticeState, setNoticeState] = useState({ text: "", n: 0 });
  // A new number each time, so a message that repeats is announced again.
  const setNotice = (text: string) => setNoticeState((was) => ({ text, n: was.n + 1 }));
  const searchId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let current = true;
    loadTree().then(
      (module) => current && setTree(module.passiveTree),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [loadTree]);

  // After a result is picked, move to the node's text: the page order puts it before the list.
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);

  const characterIds = useMemo(() => character?.build.passiveNodeIds ?? [], [character]);
  const characterSet = useMemo(() => new Set(characterIds), [characterIds]);
  const graph = useMemo(() => buildGraph(tree?.nodes ?? []), [tree]);
  const byId = useMemo(() => new Map(tree?.nodes.map((n) => [n.id, n])), [tree]);
  const className = character?.build.className ?? (chosenClass || null);
  const ownClass = Boolean(character?.build.className);
  const ascendancyName = ownClass
    ? (character?.build.ascendancy ?? null)
    : chosenAscendancy || null;
  const setup = useMemo(
    () => (tree ? setupFor(tree, className, ascendancyName) : null),
    [tree, className, ascendancyName],
  );
  const plan = useTreePlan({
    graph,
    setup,
    base: characterIds,
    // Until the tree has loaded there is nothing to plan on: that is a plan of its own.
    // The plan belongs to who is being planned for, not to when the build was imported: saving in
    // PoB2 or pasting the same code again keeps it. Picking another ascendancy keeps it too.
    planKey: !tree
      ? "loading"
      : character
        ? `character:${className ?? ""}:${character.source.kind === "pob2-sync" ? character.source.name : "code"}`
        : `class:${className ?? ""}`,
  });
  const allocated = plan.allocated;
  const planRef = useRef(plan);
  const runToken = useRef(0);
  const searchRef = useRef<Search | null>(null);
  useEffect(() => {
    planRef.current = plan;
  });
  // Another class, ascendancy or character means a running search is for a plan that is gone;
  // leaving the page ends it too.
  const planFor = `${className ?? ""}|${ascendancyName ?? ""}|${character?.importedAt ?? ""}`;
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
  const previewAdd = useMemo(() => {
    if (!setup || hoveredId === null || allocated.has(hoveredId)) return undefined;
    return new Set(pathTo(graph, allocated, setup, hoveredId) ?? []);
  }, [graph, setup, allocated, hoveredId]);
  const previewCut = useMemo(() => {
    if (!setup || hoveredId === null || !allocated.has(hoveredId)) return undefined;
    return new Set(release(graph, allocated, setup, hoveredId).removed);
  }, [graph, setup, allocated, hoveredId]);

  // What clicking the hovered node would do to the numbers.
  // The hovered node, or the selected one, so it works from the keyboard too.
  const previewId = hoveredId ?? selectedId;
  const preview = useMemo(() => {
    if (!setup || previewId === null) return null;
    const add = allocated.has(previewId) ? [] : (pathTo(graph, allocated, setup, previewId) ?? []);
    const cut = allocated.has(previewId) ? release(graph, allocated, setup, previewId).removed : [];
    if (add.length === 0 && cut.length === 0) return null;
    const after = new Set([...allocated, ...add]);
    for (const id of cut) after.delete(id);
    return compareTallies(tally(statsOf(byId, after)), rows);
  }, [byId, graph, setup, allocated, previewId, rows]);

  // Only nodes that are still allocated stay kept.
  const kept = useMemo(
    () => new Set([...pinned].filter((id) => allocated.has(id))),
    [pinned, allocated],
  );
  const statKeys = useMemo(
    () =>
      tree
        ? tally(
            statsOf(
              new Map(tree.nodes.map((n) => [n.id, n])),
              tree.nodes.map((n) => n.id),
            ),
          ).map((row) => row.key)
        : [],
    [tree],
  );

  // Only stats with a number can be weighed.
  const weighable = useMemo(
    () => statKeys.filter((key) => key.includes("#") && !/to any Attribute/.test(key)),
    [statKeys],
  );

  const fill = (objective: Objective, budget: { main: number; ascendancy: number }) => {
    if (!tree || !setup) return;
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
  const found = useMemo(
    () => (tree ? searchNodes(tree.nodes, query, kinds) : []),
    [tree, query, kinds],
  );
  const matches = useMemo(
    () => (query.trim() ? new Set(found.map((n) => n.id)) : null),
    [found, query],
  );
  const classChoice = tree?.classes.find((c) => c.name === chosenClass);
  const onMap = useMemo(
    () => [...characterSet].filter((id) => byId.has(id)).length,
    [characterSet, byId],
  );

  // The character's class start, so that the map opens where its tree begins.
  const start = useMemo(() => {
    if (!tree || !character?.build.className) return null;
    const classIndex = tree.classes.findIndex((c) => c.name === character.build.className);
    return tree.nodes.find((n) => n.classStart?.includes(classIndex)) ?? null;
  }, [tree, character]);

  if (failed) {
    return (
      <Panel>
        <p role="alert" className="text-danger">
          The passive tree could not be loaded. Reload the page to try again.
        </p>
      </Panel>
    );
  }
  if (!tree) {
    return (
      <p role="status" className="text-muted">
        Loading the tree…
      </p>
    );
  }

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
              ? "No matches"
              : `${found.length} ${found.length === 1 ? "match" : "matches"}${found.length > MAX_LISTED ? `, the first ${MAX_LISTED} listed` : ""}`}
        </p>
      </div>

      <TreeCanvas
        nodes={tree.nodes}
        bounds={tree.bounds}
        allocated={allocated}
        matches={matches}
        selectedId={selectedId}
        hoveredId={hoveredId}
        focus={focus}
        start={start}
        onHover={setHoveredId}
        added={plan.added}
        removed={plan.removed}
        previewAdd={previewAdd}
        previewCut={previewCut}
        pinned={kept}
        onSelect={(id) => {
          setSelectedId(id);
          if (id !== null) toggle(id);
        }}
      />

      <div className="flex flex-col gap-2">
        {!ownClass && (
          <div className="flex flex-wrap gap-4">
            <label className="flex flex-col gap-1">
              Class
              <select
                className="border border-line bg-background p-2"
                value={chosenClass}
                onChange={(event) => {
                  setChosenClass(event.target.value);
                  setChosenAscendancy("");
                }}
              >
                <option value="">Pick one</option>
                {tree.classes.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {classChoice && (
              <label className="flex flex-col gap-1">
                Ascendancy
                <select
                  className="border border-line bg-background p-2"
                  value={chosenAscendancy}
                  onChange={(event) => setChosenAscendancy(event.target.value)}
                >
                  <option value="">None</option>
                  {classChoice.ascendancies.flatMap((a) =>
                    a.name ? [<option key={a.id}>{a.name}</option>] : [],
                  )}
                </select>
              </label>
            )}
          </div>
        )}
        {setup ? (
          <p data-testid="plan-summary">
            Plan: +{plan.added.size}, −{plan.removed.size} against{" "}
            {character ? "your character" : "an empty tree"} · {plan.points.main} main points
            {plan.points.ascendancy > 0 ? `, ${plan.points.ascendancy} ascendancy` : ""}
          </p>
        ) : (
          <p className="text-muted">Choose a class to plan for, then click nodes to allocate.</p>
        )}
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
              setNotice("Plan reset.");
            }}
          >
            {character ? "Reset to my character" : "Reset plan"}
          </button>
        </div>
        <p
          data-testid="plan-notice"
          role="status"
          aria-live="polite"
          className="text-sm text-muted"
        >
          <span key={noticeState.n}>{noticeState.text}</span>
        </p>
        {plan.restarted && (
          <p role="status" className="text-sm text-muted">
            Another character or class, so the plan started again from its tree.
          </p>
        )}
      </div>

      <p className="text-sm text-muted">
        {character ? (
          `Your character: ${onMap} allocated nodes on the map, the plan is drawn in gold.`
        ) : (
          <>
            Import a character on{" "}
            <Link href="/" className="underline">
              Home
            </Link>{" "}
            or sync PoB2 to see its allocated nodes here.
          </>
        )}
      </p>

      <OptimizePanel
        keys={weighable}
        hasAscendancy={Boolean(setup?.ascendancy)}
        busy={search !== null}
        disabled={!setup}
        last={last}
        onFill={fill}
        onCancel={() => search?.cancel()}
      />

      <TreeStats rows={rows} changed={setup && character ? changed : []} preview={preview} />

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
              {setup && (
                <NodeActions
                  reason={notAllocatableBecause(graph, setup, shown.id)}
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
