"use client";

import { useId, useState } from "react";
import type { StatChange, StatGroup, StatRow } from "@poe2/engine";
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

/** Every word must be in the text, as in the node search. */
const matches = (text: string, query: string) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => text.toLowerCase().includes(word));
};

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
}) {
  const filterId = useId();
  const headingId = useId();
  const [query, setQuery] = useState("");
  const shown = props.rows.filter((row) => matches(row.text, query));
  const groups = [...new Set(shown.map((row) => row.group))] as StatGroup[];

  return (
    <section aria-labelledby={headingId}>
      <Panel>
        <h2 id={headingId} className="text-xl font-semibold text-gold">
          Stats from the tree
        </h2>
        <p className="mb-2 text-sm text-muted">
          Added up from the allocated nodes. Gear, level and skills are not included.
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
          placeholder="For example: attack speed, elemental"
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
