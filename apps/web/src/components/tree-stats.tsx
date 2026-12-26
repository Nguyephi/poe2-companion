"use client";

import { useId, useState } from "react";
import type { StatChange, StatGroup, StatRow } from "@poe2/engine";
import { matchesQuery } from "@/lib/tree-search";
import { Panel } from "./panel";

const sign = (n: number) => `${n < 0 ? "-" : "+"}${Math.round(Math.abs(n) * 100) / 100}`;
/** How a row changed: by how much, or for a stat with no number, whether it came or went. */
const change = (row: StatChange) =>
  row.change.length > 0
    ? row.change.map(sign).join(", ")
    : row.status === "added"
      ? "gained"
      : row.status === "removed"
        ? "lost"
        : "count changed";

/** Green for more, red for less; neither when a row did both or only its count changed. */
function tone(row: StatChange) {
  const up = row.change.some((n) => n > 0) || (row.change.length === 0 && row.status === "added");
  const down =
    row.change.some((n) => n < 0) || (row.change.length === 0 && row.status === "removed");
  return up === down ? "text-gold" : up ? "text-better" : "text-worse";
}

export function Changes({
  rows,
  label,
  before,
}: {
  rows: readonly StatChange[];
  label: string;
  /** The totals as they are, to show what each row was. */
  before?: readonly StatRow[];
}) {
  const was = new Map(before?.map((row) => [row.key, row.text]));
  return (
    <ul aria-label={label} className="flex flex-col gap-1 text-sm">
      {rows.map((row) => {
        const old = was.get(row.key);
        return (
          <li key={row.key}>
            <span>{row.text}</span> <span className={tone(row)}>({change(row)})</span>
            {old && old !== row.text && <span className="block text-muted">now: {old}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** The numbers for the planned tree, from the nodes' own text, with what the plan changed. */
export function TreeStats(props: {
  rows: readonly StatRow[];
  /** Against the character; empty when there is none. */
  changed: readonly StatChange[];
  /** What clicking the hovered node would change; null when nothing is hovered. */
  preview: readonly StatChange[] | null;
  /** The character's gear: whether its lines are in `rows`, and how many could not be counted. */
  gear?: { on: boolean; left: number; onChange(on: boolean): void };
}) {
  const filterId = useId();
  const headingId = useId();
  const [query, setQuery] = useState("");
  const shown = props.rows.filter((row) => matchesQuery(row.text, query));
  const groups = [...new Set(shown.map((row) => row.group))] as StatGroup[];

  return (
    <section aria-labelledby={headingId}>
      <Panel>
        <h2 id={headingId} className="text-xl font-semibold text-gold">
          {props.gear?.on ? "Stats from the tree and gear" : "Stats from the tree"}
        </h2>
        {props.gear && (
          <div role="group" aria-label="What to add up" className="my-2 flex">
            {([false, true] as const).map((on) => (
              <button
                key={String(on)}
                type="button"
                aria-pressed={props.gear?.on === on}
                className={`flex-1 border px-2 py-1 text-sm ${props.gear?.on === on ? "border-gold font-semibold text-gold" : "border-line text-muted hover:border-gold"}`}
                onClick={() => props.gear?.onChange(on)}
              >
                {on ? "With my gear" : "Tree only"}
              </button>
            ))}
          </div>
        )}
        <p className="mb-2 text-sm text-muted">
          {props.gear?.on
            ? `Added up from the allocated nodes and your character's equipped gear. Flasks, charms, jewels, level and skills are not included${props.gear.left > 0 ? `, nor ${props.gear.left} gear ${props.gear.left === 1 ? "line" : "lines"} that only change the item itself or need a bond` : ""}.`
            : "Added up from the allocated nodes. Gear, level and skills are not included."}
        </p>

        {props.changed.length > 0 && (
          <div className="mb-3">
            <h3 className="font-semibold">Changed against your character</h3>
            <Changes rows={props.changed} label="Changed against your character" />
          </div>
        )}
        {props.preview && props.preview.length > 0 && (
          <div className="mb-3">
            <h3 className="font-semibold">If you click this node</h3>
            <Changes rows={props.preview} label="If you click this node" before={props.rows} />
          </div>
        )}

        <label htmlFor={filterId} className="mb-1 block text-sm font-semibold">
          Filter stats
        </label>
        <input
          id={filterId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="For example: life, attack speed"
          className="mb-3 w-full border border-line bg-background p-2"
        />

        {props.rows.length === 0 ? (
          <p className="text-muted">No stats from the allocated nodes.</p>
        ) : shown.length === 0 ? (
          <p className="text-muted">No stats match.</p>
        ) : (
          <div
            tabIndex={0}
            role="group"
            aria-label="Stat totals"
            className="flex max-h-96 flex-col gap-3 overflow-y-auto lg:max-h-none lg:overflow-visible"
          >
            {groups.map((group) => (
              <div key={group}>
                <h3 className="font-semibold">{group}</h3>
                <ul className="flex flex-col gap-1 text-sm">
                  {shown
                    .filter((row) => row.group === group)
                    .map((row) => (
                      <li key={row.key}>{row.text}</li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </section>
  );
}
