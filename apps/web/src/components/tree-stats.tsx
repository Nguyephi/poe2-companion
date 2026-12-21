"use client";

import { useId, useState } from "react";
import type { StatChange, StatGroup, StatRow } from "@poe2/engine";
import { Panel } from "./panel";

const sign = (n: number) => `${n < 0 ? "−" : "+"}${Math.round(Math.abs(n) * 100) / 100}`;
const change = (row: StatChange) => row.change.map(sign).join(", ");

/** Every word must be in the text, as in the node search. */
const matches = (text: string, query: string) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => text.toLowerCase().includes(word));
};

function Changes({ rows, label }: { rows: readonly StatChange[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-col gap-1 text-sm">
      {rows.map((row) => (
        <li key={row.key}>
          {row.text} <span className="text-gold">({change(row)})</span>
        </li>
      ))}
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
  const [query, setQuery] = useState("");
  const shown = props.rows.filter((row) => matches(row.text, query));
  const groups = [...new Set(shown.map((row) => row.group))] as StatGroup[];

  return (
    <section aria-label="Stats from the tree">
      <Panel>
        <h2 className="text-xl font-semibold text-gold">Stats from the tree</h2>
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
            <Changes rows={props.preview} label="If you click this node" />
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
          <p className="text-muted">Nothing allocated yet.</p>
        ) : shown.length === 0 ? (
          <p className="text-muted">No stats match.</p>
        ) : (
          <div className="flex max-h-96 flex-col gap-3 overflow-y-auto">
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
