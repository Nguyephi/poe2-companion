"use client";

import { useId, useMemo, useState } from "react";
import { presetObjective, type Objective } from "@poe2/engine";
import { Panel } from "./panel";

const PRESETS = [
  ["attack-speed", "Attack speed"],
  ["elemental-damage", "Elemental damage"],
  ["life-defences", "Life and defences"],
  ["minions", "Minions"],
  ["critical", "Critical hits"],
] as const;
type Preset = (typeof PRESETS)[number][0];

/** The points the community guides give for a level 100 character; the user can change them. */
export const DEFAULT_BUDGET = { main: 123, ascendancy: 8 };

export interface Run {
  main: number;
  ascendancy: number;
  score: number;
  ms: number;
}

/** Choose what to maximize and how many points to spend, then fill the tree. */
export function OptimizePanel(props: {
  /** Every stat the tree has, as tally keys. */
  keys: readonly string[];
  hasAscendancy: boolean;
  busy: boolean;
  disabled: boolean;
  last: Run | null;
  onFill(objective: Objective, budget: { main: number; ascendancy: number }): void;
  onCancel(): void;
}) {
  const id = useId();
  const [choice, setChoice] = useState<Preset | "custom">("attack-speed");
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [find, setFind] = useState("");
  const [main, setMain] = useState(DEFAULT_BUDGET.main);
  const [ascendancy, setAscendancy] = useState(DEFAULT_BUDGET.ascendancy);

  const listed = useMemo(() => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean);
    return props.keys
      .filter((key) => words.every((word) => key.toLowerCase().includes(word)))
      .slice(0, 12);
  }, [props.keys, find]);
  const chosen = Object.entries(weights).filter(([, weight]) => weight > 0);
  const count = (value: number) =>
    Math.max(0, Math.min(DEFAULT_BUDGET.main, Math.floor(value) || 0));

  const objective = (): Objective =>
    choice === "custom" ? Object.fromEntries(chosen) : presetObjective(choice, props.keys);
  const canFill = !props.disabled && (choice !== "custom" || chosen.length > 0);

  return (
    <section aria-labelledby={`${id}-h`}>
      <Panel>
        <h2 id={`${id}-h`} className="text-xl font-semibold text-gold">
          Fill the tree
        </h2>
        <p className="mb-3 text-sm text-muted">
          Finds a connected tree that spends all the points on the stats you choose. It replaces the
          plan in this tab, except the nodes you keep. It is the best one the search found, not a
          proven best, and it counts only the tree&apos;s own numbers: gear, level and skills are
          not included.
        </p>

        <div className="mb-3 flex flex-wrap gap-4">
          <label className="flex flex-col gap-1">
            Maximize
            <select
              className="border border-line bg-background p-2"
              value={choice}
              onChange={(event) => setChoice(event.target.value as Preset | "custom")}
            >
              {PRESETS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
              <option value="custom">My own stats</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Points to spend
            <input
              type="number"
              min={0}
              max={DEFAULT_BUDGET.main}
              className="w-24 border border-line bg-background p-2"
              value={main}
              onChange={(event) => setMain(count(event.target.valueAsNumber))}
            />
          </label>
          {props.hasAscendancy && (
            <label className="flex flex-col gap-1">
              Ascendancy points
              <input
                type="number"
                min={0}
                max={DEFAULT_BUDGET.ascendancy}
                className="w-24 border border-line bg-background p-2"
                value={ascendancy}
                onChange={(event) =>
                  setAscendancy(
                    Math.min(DEFAULT_BUDGET.ascendancy, count(event.target.valueAsNumber)),
                  )
                }
              />
            </label>
          )}
        </div>
        <p className="mb-3 text-sm text-muted">
          123 points and 8 ascendancy points are what community guides give for level 100. Change
          them to match your game.
        </p>

        {choice === "custom" && (
          <div className="mb-3">
            <label htmlFor={`${id}-find`} className="mb-1 block text-sm font-semibold">
              Find a stat to weigh
            </label>
            <input
              id={`${id}-find`}
              type="search"
              value={find}
              onChange={(event) => setFind(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="For example: attack speed"
              className="mb-2 w-full border border-line bg-background p-2"
            />
            <ul aria-label="Stats to weigh" className="flex flex-col gap-1 text-sm">
              {listed.map((key) => (
                <li key={key} className="flex items-center gap-2">
                  <select
                    aria-label={`Weight of ${key.replace(/\+?#/g, "N")}`}
                    className="border border-line bg-background p-1"
                    value={weights[key] ?? 0}
                    onChange={(event) =>
                      setWeights({ ...weights, [key]: Number(event.target.value) })
                    }
                  >
                    {[0, 1, 2, 3, 4, 5].map((weight) => (
                      <option key={weight} value={weight}>
                        {weight === 0 ? "Ignore" : `Weight ${weight}`}
                      </option>
                    ))}
                  </select>
                  {key}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-muted">
              {chosen.length === 0 ? "Give at least one stat a weight." : "Weighing:"}
            </p>
            {chosen.length > 0 && (
              <ul aria-label="Chosen stats" className="flex flex-col gap-1 text-sm">
                {chosen.map(([key, weight]) => (
                  <li key={key} className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-quiet"
                      aria-label={`Stop weighing ${key.replace(/\+?#/g, "N")}`}
                      onClick={() => setWeights({ ...weights, [key]: 0 })}
                    >
                      Remove
                    </button>
                    Weight {weight}: {key}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn"
            disabled={!canFill || props.busy}
            onClick={() =>
              props.onFill(objective(), { main, ascendancy: props.hasAscendancy ? ascendancy : 0 })
            }
          >
            {props.busy ? "Searching…" : "Fill the tree"}
          </button>
          {props.busy && (
            <button type="button" className="btn btn-quiet" onClick={props.onCancel}>
              Cancel
            </button>
          )}
          {props.disabled && !props.busy && (
            <span className="text-sm text-muted">Pick a class above to fill.</span>
          )}
        </div>
        <p className="mt-2 text-sm text-muted">
          {props.last
            ? `Filled: ${props.last.main} ${props.last.main === 1 ? "point" : "points"} and ${props.last.ascendancy} ascendancy ${props.last.ascendancy === 1 ? "point" : "points"}. Search score ${Math.round(props.last.score * 100) / 100} (a made-up weighting of the tree's numbers, not a game value), searched in ${props.last.ms} ms. Undo puts your plan back.`
            : ""}
        </p>
      </Panel>
    </section>
  );
}
