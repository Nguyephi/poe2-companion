"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { optimizeInWorker, type Optimize } from "@/lib/optimize-client";
import {
  addPlanner,
  loadPlanners,
  MAX_NAME,
  MAX_PLANNERS,
  nameOf,
  nextId,
  planKeyOf,
  removePlanner,
  renamePlanner,
  savePlanners,
  type Planner,
} from "@/lib/planner-store";
import { savePlan } from "@/lib/use-tree-plan";
import { useCharacter } from "./character-provider";
import { Panel } from "./panel";
import { TreeWorkspace, type Memory, type Snapshot, type Tab } from "./tree-workspace";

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
  const [plans] = useState<Memory>(() => new Map());
  const [withGear, setWithGear] = useState(false);
  /** A tab waiting for its name before it is made: empty, or a copy of the tree that is open. */
  const [naming, setNaming] = useState<{ first: Snapshot; take(): Snapshot } | "new" | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  /** The planner waiting for a second click before it is deleted. */
  const [deleting, setDeleting] = useState<number | null>(null);
  const planner = planners.find((p) => tabOf(p) === active);
  const ids = [CHARACTER, ...planners.map(tabOf)];

  /** A number may be used again: what was held for it goes. */
  const forget = (id: number) => {
    for (const key of plans.keys()) if (key.startsWith(planKeyOf(id, ""))) plans.delete(key);
  };
  const keep = (list: Planner[]) => {
    setPlanners(list);
    savePlanners(list);
  };
  // The id of what to focus once the bar has been redrawn.
  const focusNext = useRef<string | null>(null);
  const open = (id: string) => {
    // Already open: nothing redraws, so focus it now and leave no request waiting.
    if (id === active) return document.getElementById(`tab-${id}`)?.focus();
    focusNext.current = `tab-${id}`;
    // A copy is of the tree that was open.
    setNaming(null);
    setChosen(id);
  };
  useEffect(() => {
    if (focusNext.current === null) return;
    document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  });
  const remove = (id: number) => {
    if (deleting !== id) return setDeleting(id);
    setDeleting(null);
    const list = removePlanner(planners, id);
    forget(id);
    keep(list);
    open(planner?.id === id ? tabOf(list[0] as Planner) : active);
  };

  const create = (name: string) => {
    const copy = naming === null || naming === "new" ? null : naming.take();
    const list = addPlanner(planners, { ...copy, name });
    const made = list.at(-1) as Planner;
    if (copy) {
      const key = planKeyOf(made.id, copy.className);
      savePlan(key, copy.nodes, copy.locked);
      // Held here too, in case the browser does not let us save.
      plans.set(key, {
        key,
        allocated: new Set(copy.nodes),
        locked: new Set(copy.locked),
        undo: [],
        base: [],
      });
    }
    setNaming(null);
    keep(list);
    open(tabOf(made));
  };
  const rename = (id: number, name: string) => {
    keep(renamePlanner(planners, id, name));
    setRenaming(null);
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

  const bar = (
    <div data-testid="tree-tabs" className="flex flex-wrap items-end gap-1 border-b border-line">
      {naming && (
        <NameForm
          key={naming === "new" ? "new" : "copy"}
          copy={naming !== "new"}
          suggestion={naming === "new" ? `Planner ${nextId(planners)}` : naming.first.name}
          left={naming === "new" ? 0 : naming.first.left}
          onCreate={create}
          onCancel={() => {
            focusNext.current = naming === "new" ? "new-tab" : "save-as-tab";
            setNaming(null);
          }}
        />
      )}
      <div
        role="tablist"
        aria-label="Trees"
        className="flex flex-wrap gap-1"
        onKeyDown={(event) => {
          const at = ids.indexOf(active);
          const to: Record<string, number> = {
            ArrowRight: at + 1,
            ArrowLeft: at - 1 + ids.length,
            Home: 0,
            End: ids.length - 1,
          };
          const next = to[event.key];
          if (next === undefined) return;
          event.preventDefault();
          open(ids[next % ids.length] as string);
        }}
      >
        {ids.map((id) => {
          const own = planners.find((p) => tabOf(p) === id);
          const name = own ? nameOf(own) : "My character";
          const on = id === active;
          return (
            <div
              key={id}
              role="presentation"
              className={`flex items-center border border-b-0 ${on ? "border-gold" : "border-line"}`}
            >
              {own && renaming === own.id && (
                <input
                  autoFocus
                  aria-label={`New name for ${name}`}
                  defaultValue={name}
                  maxLength={MAX_NAME}
                  className="w-40 border border-gold bg-background px-2 py-1"
                  onFocus={(event) => event.target.select()}
                  onBlur={(event) => rename(own.id, event.target.value)}
                  onKeyDown={(event) => {
                    // The arrow keys move in the text here, not between tabs.
                    event.stopPropagation();
                    if (event.key !== "Enter" && event.key !== "Escape") return;
                    focusNext.current = `tab-${id}`;
                    if (event.key === "Enter") rename(own.id, event.currentTarget.value);
                    else setRenaming(null);
                  }}
                />
              )}
              <button
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="tree-panel"
                tabIndex={on ? 0 : -1}
                hidden={own !== undefined && renaming === own.id}
                title={own ? "Double-click or press F2 to rename" : undefined}
                className={`px-3 py-1.5 ${on ? "font-semibold text-gold" : "text-muted"}`}
                onClick={() => open(id)}
                onDoubleClick={() => own && setRenaming(own.id)}
                onKeyDown={(event) => {
                  if (event.key === "F2" && own) setRenaming(own.id);
                }}
              >
                {name}
              </button>
              {own && planners.length > 1 && (
                <button
                  type="button"
                  className="mr-1 px-2 py-1 text-muted hover:text-danger"
                  aria-label={`${deleting === own.id ? "Really delete" : "Delete"} ${name}`}
                  title={`Delete ${name}`}
                  onBlur={() => setDeleting(null)}
                  // The second click of a double click is not an answer to "Delete?".
                  onClick={(event) => event.detail > 1 || remove(own.id)}
                >
                  {deleting === own.id ? <span className="text-danger">Delete?</span> : <Trash />}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button
        id="new-tab"
        type="button"
        className="border border-b-0 border-line px-3 py-1.5 text-gold hover:border-gold"
        aria-label="New planner"
        title="New planner"
        disabled={planners.length >= MAX_PLANNERS}
        onClick={() => setNaming("new")}
      >
        +
      </button>
    </div>
  );

  return tab ? (
    <TreeWorkspace
      key={active}
      tree={tree}
      tab={tab}
      tabBar={bar}
      character={character}
      optimize={optimize}
      plans={plans}
      withGear={withGear}
      onWithGear={setWithGear}
      onSaveAs={
        planners.length < MAX_PLANNERS ? (take) => setNaming({ first: take(), take }) : null
      }
    />
  ) : (
    <div className="flex flex-col gap-4">
      {bar}
      <div id="tree-panel" role="tabpanel" aria-labelledby={`tab-${active}`}>
        <Panel>
          <p>
            No character yet. Import a code on{" "}
            <Link href="/" className="underline">
              Home
            </Link>{" "}
            or sync PoB2 to see its tree here, or open a planner tab.
          </p>
        </Panel>
      </div>
    </div>
  );
}

/** Asks what to call a new tab: nothing is made until it is confirmed. */
function NameForm(props: {
  copy: boolean;
  suggestion: string;
  /** How many nodes the new tab cannot hold. */
  left: number;
  onCreate(name: string): void;
  onCancel(): void;
}) {
  const id = useId();
  const [name, setName] = useState(props.suggestion);
  return (
    <form
      aria-label={props.copy ? "Save as a new tab" : "New tab"}
      className="mb-1 flex w-full flex-wrap items-center gap-2 border border-gold bg-surface p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) props.onCreate(name);
      }}
      onKeyDown={(event) => event.key === "Escape" && props.onCancel()}
    >
      <label htmlFor={id}>{props.copy ? "Save this tree as" : "Name the new tab"}</label>
      <input
        id={id}
        autoFocus
        value={name}
        maxLength={MAX_NAME}
        autoComplete="off"
        className="w-60 border border-line bg-background p-1"
        onFocus={(event) => event.target.select()}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" className="btn" disabled={!name.trim()}>
        {props.copy ? "Save tab" : "Create tab"}
      </button>
      <button type="button" className="btn btn-quiet" onClick={props.onCancel}>
        Cancel
      </button>
      {props.left > 0 && (
        <p className="text-sm text-muted">
          Leaves out {props.left} {props.left === 1 ? "node" : "nodes"} that nothing joins to the
          start.
        </p>
      )}
    </form>
  );
}

function Trash() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}
