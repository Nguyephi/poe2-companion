"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { PassiveTree } from "@poe2/data/passive-tree";
import { optimizeInWorker, type Optimize } from "@/lib/optimize-client";
import {
  addPlanner,
  closePlanner,
  isOpen,
  loadPlanners,
  MAX_NAME,
  MAX_PLANNERS,
  nameOf,
  nextId,
  openPlanner,
  pinPlanner,
  planKeyOf,
  PLANNERS_KEY,
  removePlanner,
  renamePlanner,
  savePlanners,
  seasonsOf,
  setSeason,
  type Planner,
} from "@/lib/planner-store";
import { PLAN_KEYS, savePlan } from "@/lib/use-tree-plan";
import { BuildsDrawer, SeasonField } from "./builds-drawer";
import { useCharacter } from "./character-provider";
import { Cross } from "./icons";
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
    character ? CHARACTER : tabOf(planners.find(isOpen) as Planner),
  );
  const [plans] = useState<Memory>(() => new Map());
  const [withGear, setWithGear] = useState(false);
  /** A tab waiting for its name before it is made: empty, or a copy of the tree that is open. */
  const [naming, setNaming] = useState<{ first: Snapshot; take(): Snapshot } | "new" | null>(null);
  const [renaming, setRenaming] = useState<number | null>(null);
  const [drawer, setDrawer] = useState(false);
  const planner = planners.find((p) => tabOf(p) === active);
  const tabs = planners.filter(isOpen);
  const ids = [CHARACTER, ...tabs.map(tabOf)];
  const seasons = seasonsOf(planners);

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
  /** The button a new tab was asked for with, to go back to if it is cancelled. */
  const asked = useRef("new-tab");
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
    const list = removePlanner(planners, id);
    forget(id);
    keep(list);
    if (planner?.id !== id) return;
    // A copy waiting for its name was of the tree that is gone.
    setNaming((was) => (was === "new" ? was : null));
    setChosen(tabOf(list.find(isOpen) as Planner));
  };
  // Another window changed the list: take it over, or the next save here would undo it.
  useEffect(() => {
    const listen = (event: StorageEvent) => {
      // A plan changed there: what is held of it here is old.
      if (event.key?.startsWith(PLAN_KEYS)) plans.delete(event.key.slice(PLAN_KEYS.length));
      if (event.key !== PLANNERS_KEY && event.key !== null) return;
      const list = loadPlanners();
      for (const { id } of planners) if (!list.some((p) => p.id === id)) forget(id);
      if (!planner) return setPlanners(list);
      if (list.some((p) => p.id === planner.id)) {
        // Closed over there, but still in use here.
        return setPlanners(openPlanner(list, planner.id, planner.id));
      }
      setPlanners(list);
      setNaming((was) => (was === "new" ? was : null));
      setChosen(tabOf(list.find(isOpen) as Planner));
    };
    window.addEventListener("storage", listen);
    return () => window.removeEventListener("storage", listen);
  });
  /** Takes the tab away; the build stays in the drawer. */
  const close = (id: number) => {
    const at = tabs.findIndex((p) => p.id === id);
    const list = closePlanner(planners, id);
    keep(list);
    open(planner?.id === id ? tabOf((tabs[at + 1] ?? tabs[at - 1]) as Planner) : active);
  };
  const openBuild = (id: number) => {
    keep(openPlanner(planners, id, planner?.id));
    setDrawer(false);
    open(`planner-${id}`);
  };

  const create = (name: string, season: string) => {
    const copy = naming === null || naming === "new" ? null : naming.take();
    const list = addPlanner(planners, { ...copy, name, season }, planner?.id);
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
          seasons={seasons}
          season={character?.build.league ?? seasons[0] ?? ""}
          onCreate={create}
          onCancel={() => {
            focusNext.current = naming === "new" ? asked.current : "save-as-tab";
            setNaming(null);
          }}
        />
      )}
      <button
        id="your-builds"
        type="button"
        className="border border-b-0 border-line px-3 py-1.5 text-gold hover:border-gold"
        aria-expanded={drawer}
        onClick={() => setDrawer(!drawer)}
      >
        Your builds ({planners.length})
      </button>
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
              {own && tabs.length > 1 && (
                <button
                  type="button"
                  className="mr-1 px-2 py-1 text-muted hover:text-gold"
                  aria-label={`Close ${name}`}
                  title="Close the tab. The build stays in Your builds."
                  // A double click must not close the tab that slides into its place.
                  onClick={(event) => event.detail > 1 || close(own.id)}
                >
                  <Cross />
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
        onClick={() => {
          asked.current = "new-tab";
          setNaming("new");
        }}
      >
        +
      </button>
    </div>
  );

  // Beside the workspace, not in the bar: the bar is made anew with every tab.
  const page = tab ? (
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
      onNewTab={
        planners.length < MAX_PLANNERS
          ? () => {
              asked.current = "plan-another";
              setNaming("new");
            }
          : null
      }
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
  return (
    <>
      {page}
      {drawer && (
        <BuildsDrawer
          planners={planners}
          active={planner?.id}
          onOpen={openBuild}
          onPin={(id, on) => keep(pinPlanner(planners, id, on))}
          onEdit={(id, name, season) =>
            keep(setSeason(renamePlanner(planners, id, name), id, season))
          }
          onDelete={remove}
          onClose={() => {
            focusNext.current = "your-builds";
            setDrawer(false);
          }}
        />
      )}
    </>
  );
}

/** Asks what to call a new tab: nothing is made until it is confirmed. */
function NameForm(props: {
  copy: boolean;
  suggestion: string;
  /** How many nodes the new tab cannot hold. */
  left: number;
  seasons: readonly string[];
  /** What to suggest: the season being played, as far as we know. */
  season: string;
  onCreate(name: string, season: string): void;
  onCancel(): void;
}) {
  const id = useId();
  const [name, setName] = useState(props.suggestion);
  const [season, setSeason] = useState(props.season);
  return (
    <form
      aria-label={props.copy ? "Save as a new tab" : "New tab"}
      className="mb-1 flex w-full flex-wrap items-center gap-2 border border-gold bg-surface p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) props.onCreate(name, season);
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
      <SeasonField seasons={props.seasons} value={season} onChange={setSeason} />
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
