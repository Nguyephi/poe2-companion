"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { StatChange, StatGroup, StatRow } from "@poe2/engine";
import type { PobEquippedItem } from "@poe2/items";
import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import type { StatLock } from "@/lib/stat-locks";
import { isSituational, itemLines } from "@/lib/stat-sources";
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
  /** The stat pointed at, whose nodes are lit on the map, and those locked to stay lit. */
  lit?: string | null;
  locks?: readonly StatLock[];
  /** The gear each stat comes from, when gear is counted. */
  sources?: ReadonlyMap<string, readonly PobEquippedItem[]>;
  onPoint?(key: string | null): void;
  /** Locks or unlocks a stat; `show` also moves the map to its nodes. */
  onLock?(key: string, show: boolean): void;
}) {
  const filterId = useId();
  const headingId = useId();
  const [query, setQuery] = useState("");
  const shown = props.rows.filter((row) => matchesQuery(row.text, query));
  const groups = [...new Set(shown.map((row) => row.group))] as StatGroup[];
  const [closed, setClosed] = useState<ReadonlySet<StatGroup>>(new Set());
  const [full, setFull] = useState<ReadonlySet<StatGroup>>(new Set());
  const flip = (set: ReadonlySet<StatGroup>, group: StatGroup) => {
    const next = new Set(set);
    if (!next.delete(group)) next.add(group);
    return next;
  };
  const line = (row: StatRow) => (
    <StatLine
      key={row.key}
      row={row}
      lit={props.lit === row.key}
      colour={props.locks?.find((lock) => lock.key === row.key)?.colour}
      gear={props.sources?.get(row.key)}
      onPoint={props.onPoint}
      onLock={props.onLock}
    />
  );

  return (
    <section aria-labelledby={headingId}>
      <Panel>
        <h2 id={headingId} className="text-xl font-semibold text-gold">
          Stats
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
                {on ? "With gear" : "Tree only"}
              </button>
            ))}
          </div>
        )}
        <p className="mb-2 text-sm text-muted">
          {props.gear?.on
            ? `Added up from the allocated nodes and your character's equipped gear. Flasks, charms, jewels, level and skills are not included${props.gear.left > 0 ? `, nor ${props.gear.left} gear ${props.gear.left === 1 ? "line" : "lines"} that only change the item itself or need a bond` : ""}.`
            : "Added up from the allocated nodes. Gear, level and skills are not included."}
        </p>

        {props.onLock && props.rows.length > 0 && (
          <p className="mb-2 text-sm text-muted">
            Point at a stat to see its nodes. Right-click it, tap it or press L to lock it, and lock
            more to compare.
          </p>
        )}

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
            {groups.map((group) => {
              const own = shown.filter((row) => row.group === group);
              // A filter shows all it finds; otherwise the lines read less often wait below.
              const plain = own
                .filter((row) => query.trim() || !isSituational(row))
                .sort((a, b) => Math.abs(b.values[0] ?? 0) - Math.abs(a.values[0] ?? 0));
              const rest = own.filter((row) => !plain.includes(row));
              const open = query.trim() !== "" || !closed.has(group);
              return (
                <div key={group}>
                  <h3 className="border-b border-line font-semibold">
                    <button
                      type="button"
                      aria-expanded={open}
                      className="flex w-full cursor-pointer justify-between py-1 text-left hover:text-gold"
                      onClick={() => setClosed(flip(closed, group))}
                    >
                      {group}
                      <span aria-hidden className="font-sans text-sm text-muted">
                        {own.length} {open ? "▾" : "▸"}
                      </span>
                    </button>
                  </h3>
                  {open && (
                    <>
                      <ul className="mt-1 flex flex-col text-sm">
                        {plain.map(line)}
                        {full.has(group) && rest.map(line)}
                      </ul>
                      {rest.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={full.has(group)}
                          aria-label={`${full.has(group) ? "Hide" : rest.length} situational in ${group}`}
                          className="mt-1 cursor-pointer px-2 text-sm text-gold underline"
                          onClick={() => setFull(flip(full, group))}
                        >
                          {full.has(group) ? "Hide situational" : `${rest.length} situational`}
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </section>
  );
}

/**
 * One total. Pointing at it lights up where it comes from. A right-click or L locks that, and so
 * does a click, which also moves the map there.
 */
function StatLine({
  row,
  lit,
  colour,
  gear,
  onPoint,
  onLock,
}: {
  row: StatRow;
  lit: boolean;
  /** Its ring's colour on the map, while it is locked. */
  colour: string | undefined;
  gear: readonly PobEquippedItem[] | undefined;
  onPoint?: (key: string | null) => void;
  onLock?: (key: string, show: boolean) => void;
}) {
  const tip = useId();
  /** Where the line is on the screen while it is pointed at: the gear box goes beside it. */
  const [at, setAt] = useState<DOMRect | null>(null);
  const point = (element: Element) => {
    setAt(element.getBoundingClientRect());
    onPoint?.(row.key);
  };
  const leave = () => {
    setAt(null);
    onPoint?.(null);
  };
  const shown = at !== null && gear !== undefined;
  const own = useRef<HTMLButtonElement>(null);
  // The box is fixed to the screen: when the page moves under it, it goes along with a stat that
  // has the focus, and closes for one that was only pointed at.
  useEffect(() => {
    if (!shown) return;
    const hide = () => setAt(null);
    const move = () =>
      own.current && document.activeElement === own.current
        ? setAt(own.current.getBoundingClientRect())
        : hide();
    const key = (event: KeyboardEvent) => event.key === "Escape" && hide();
    window.addEventListener("scroll", move, true);
    document.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("scroll", move, true);
      document.removeEventListener("keydown", key);
    };
  }, [shown]);
  return (
    <li>
      <button
        ref={own}
        type="button"
        aria-pressed={colour !== undefined}
        aria-describedby={shown ? tip : undefined}
        className={`w-full cursor-pointer border-l-4 px-2 py-0.5 text-left ${lit ? "border-gold" : "border-transparent"} ${lit || colour ? "bg-gold/10" : ""}`}
        style={colour ? { borderColor: colour } : undefined}
        onPointerEnter={(event) => point(event.currentTarget)}
        onPointerLeave={leave}
        onFocus={(event) => point(event.currentTarget)}
        onBlur={leave}
        onClick={() => onLock?.(row.key, true)}
        onContextMenu={(event) => {
          event.preventDefault();
          onLock?.(row.key, false);
        }}
        onKeyDown={(event) => {
          if (event.key.toLowerCase() !== "l" || event.ctrlKey || event.metaKey || event.altKey)
            return;
          event.stopPropagation();
          if (!event.repeat) onLock?.(row.key, false);
        }}
      >
        {row.text}
      </button>
      {shown && <GearBox id={tip} at={at} stat={row.key} gear={gear} />}
    </li>
  );
}

/** The items a stat comes from, with all they say and the lines that count marked. */
function GearBox({
  id,
  at,
  stat,
  gear,
}: {
  id: string;
  at: DOMRect;
  stat: string;
  gear: readonly PobEquippedItem[];
}) {
  // Left of the stats panel; where there is no room, along the foot of the screen.
  const beside = at.left > 320;
  // All an item says fits for a few items; for more, only what counts.
  const brief = !beside || gear.length > 4;
  const box = useRef<HTMLDivElement>(null);
  // Level with the stat, and as high up as it takes to stay on the screen.
  useLayoutEffect(() => {
    if (!box.current || !beside) return;
    const top = Math.min(at.top, window.innerHeight - box.current.offsetHeight - 8);
    box.current.style.top = `${Math.max(8, top)}px`;
  }, [at, beside, gear]);
  return (
    <div
      ref={box}
      id={id}
      role="tooltip"
      className="pointer-events-none fixed z-20 flex max-h-[95dvh] flex-row-reverse flex-wrap items-start gap-2 overflow-hidden text-sm"
      style={
        beside
          ? { right: window.innerWidth - at.left + 12, maxWidth: at.left - 24 }
          : { left: 8, right: 8, ...(at.top > window.innerHeight / 2 ? { top: 8 } : { bottom: 8 }) }
      }
    >
      {gear.map(({ slot, item }) => (
        <div key={slot} className="w-64 border border-gold bg-surface p-3 shadow-lg">
          <p className={`font-display font-semibold ${rarityClass(item.rarity)}`}>
            {itemName(item)}
          </p>
          <p className="mb-1 text-xs text-muted">{slot}</p>
          <ul>
            {itemLines(item, stat)
              .filter((line) => !brief || line.gives)
              .map(({ text, gives }, index) => (
                <li key={index} className={gives ? "font-semibold text-gold" : "text-muted"}>
                  {gives && <span className="sr-only">Counts: </span>}
                  {text}
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
