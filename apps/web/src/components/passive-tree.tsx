"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { searchNodes, type SearchKind } from "@/lib/tree-search";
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
export function PassiveTreeViewer({ loadTree = loadFromData }: { loadTree?: Loader }) {
  const [tree, setTree] = useState<PassiveTree | null>(null);
  const [failed, setFailed] = useState(false);
  const { character } = useCharacter();
  const [query, setQuery] = useState("");
  const [kinds, setKinds] = useState<SearchKind[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [focus, setFocus] = useState<{ id: number; seq: number } | null>(null);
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

  const allocated = useMemo(() => new Set(character?.build.passiveNodeIds ?? []), [character]);
  const found = useMemo(
    () => (tree ? searchNodes(tree.nodes, query, kinds) : []),
    [tree, query, kinds],
  );
  const matches = useMemo(
    () => (query.trim() ? new Set(found.map((n) => n.id)) : null),
    [found, query],
  );
  const byId = useMemo(() => new Map(tree?.nodes.map((n) => [n.id, n])), [tree]);
  const onMap = useMemo(
    () => [...allocated].filter((id) => byId.has(id)).length,
    [allocated, byId],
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
        onSelect={setSelectedId}
      />

      <p className="text-sm text-muted">
        {character ? (
          `Your character: ${onMap} allocated nodes on the map, drawn in gold.`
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
                {character ? ` · ${allocated.has(shown.id) ? "Allocated" : "Not allocated"}` : ""}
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
