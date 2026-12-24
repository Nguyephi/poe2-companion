"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { optimizeInWorker, type Optimize } from "@/lib/optimize-client";
import {
  addPlanner,
  loadPlanners,
  MAX_PLANNERS,
  removePlanner,
  savePlanners,
  type Planner,
} from "@/lib/planner-store";
import { useCharacter } from "./character-provider";
import { Panel } from "./panel";
import { TreeWorkspace, type Tab } from "./tree-workspace";

/** Must keep its identity between renders: a new function loads the tree again. */
type Loader = () => Promise<{ passiveTree: PassiveTree }>;

/** A chunk of its own: only this page downloads the tree. */
const loadFromData: Loader = () => import("@poe2/data/passive-tree");

const CHARACTER = "character";
const tabOf = (planner: Planner) => `planner-${planner.id}`;

/** The passive tree: a tab for the imported character, and tabs for planning builds. */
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
  return <Tabs tree={tree} character={character} optimize={optimize} />;
}

/** Mounted only once the tree is there, so in the browser: storage can be read at once. */
function Tabs({
  tree,
  character,
  optimize,
}: {
  tree: PassiveTree;
  character: ReturnType<typeof useCharacter>["character"];
  optimize: Optimize;
}) {
  const [planners, setPlanners] = useState(loadPlanners);
  // Chosen once: a build arriving from PoB2 must not take the user off the tab they are on.
  const [active, setChosen] = useState(() =>
    character ? CHARACTER : tabOf(planners[0] as Planner),
  );
  const [memory] = useState(() => ({ plans: new Map(), pins: new Map() }));
  /** The planner waiting for a second click before it is deleted. */
  const [deleting, setDeleting] = useState<number | null>(null);
  const planner = planners.find((p) => tabOf(p) === active);
  const ids = [CHARACTER, ...planners.map(tabOf)];

  /** A number may be used again: what was held for it goes. */
  const forget = (id: number) => {
    for (const key of memory.plans.keys()) {
      if (key.startsWith(`planner:${id}:`)) memory.plans.delete(key);
    }
    memory.pins.delete(String(id));
  };
  const keep = (list: Planner[]) => {
    setPlanners(list);
    savePlanners(list);
  };
  const open = (id: string) => {
    setChosen(id);
    document.getElementById(`tab-${id}`)?.focus();
  };

  const tab: Tab | null = planner
    ? {
        kind: "planner",
        planner,
        onChange: (next) => keep(planners.map((p) => (p.id === next.id ? next : p))),
      }
    : character
      ? { kind: "character", character }
      : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2 border-b border-line">
        <div
          role="tablist"
          aria-label="Trees"
          className="flex flex-wrap gap-1"
          onKeyDown={(event) => {
            if (event.key === "Home" || event.key === "End") {
              event.preventDefault();
              open(ids[event.key === "Home" ? 0 : ids.length - 1] as string);
              return;
            }
            const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
            if (!step) return;
            event.preventDefault();
            open(ids[(ids.indexOf(active) + step + ids.length) % ids.length] as string);
          }}
        >
          {ids.map((id) => (
            <button
              key={id}
              id={`tab-${id}`}
              type="button"
              role="tab"
              aria-selected={id === active}
              aria-controls="tree-panel"
              tabIndex={id === active ? 0 : -1}
              className={`border border-b-0 px-4 py-2 ${id === active ? "border-gold font-semibold text-gold" : "border-line text-muted"}`}
              onClick={() => setChosen(id)}
            >
              {id === CHARACTER ? "My character" : `Planner ${id.slice("planner-".length)}`}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-quiet mb-1"
          disabled={planners.length >= MAX_PLANNERS}
          onClick={() => {
            const list = addPlanner(planners);
            keep(list);
            setChosen(tabOf(list.at(-1) as Planner));
          }}
        >
          New planner
        </button>
        {planner && planners.length > 1 && (
          <button
            type="button"
            className="btn btn-quiet mb-1"
            onBlur={() => setDeleting(null)}
            onClick={() => {
              if (deleting !== planner.id) return setDeleting(planner.id);
              setDeleting(null);
              const list = removePlanner(planners, planner.id);
              forget(planner.id);
              keep(list);
              open(tabOf(list[0] as Planner));
            }}
          >
            {deleting === planner.id ? "Really delete it?" : "Delete this planner"}
          </button>
        )}
      </div>

      <div id="tree-panel" role="tabpanel" aria-labelledby={`tab-${active}`}>
        {tab ? (
          <TreeWorkspace
            key={active}
            tree={tree}
            tab={tab}
            character={character}
            optimize={optimize}
            memory={memory}
          />
        ) : (
          <Panel>
            <p>
              No character yet. Import a code on{" "}
              <Link href="/" className="underline">
                Home
              </Link>{" "}
              or sync PoB2 to see its tree here, or open a planner tab.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}
