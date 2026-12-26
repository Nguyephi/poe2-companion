"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  groupPlanners,
  isOpen,
  MAX_NAME,
  nameOf,
  seasonsOf,
  type Planner,
} from "@/lib/planner-store";
import { Pin, Trash } from "./icons";

/** Every build the user has, by season and class. Beside the tree, which stays in use behind it. */
export function BuildsDrawer({
  planners,
  active,
  onOpen,
  onPin,
  onEdit,
  onDelete,
  onClose,
}: {
  planners: readonly Planner[];
  /** The build that is on screen, if one is. */
  active: number | undefined;
  onOpen(id: number): void;
  onPin(id: number, on: boolean): void;
  onEdit(id: number, name: string, season: string): void;
  onDelete(id: number): void;
  onClose(): void;
}) {
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const groups = groupPlanners(planners, query);
  const seasons = seasonsOf(planners);

  const drawer = useRef<HTMLElement>(null);
  // For when the tree has the focus. Keys pressed inside are handled below, and a text box
  // elsewhere has its own Escape. Checked here, since stopping the event does not keep it from
  // the document: React listens there too.
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const on = event.target;
      if (event.key !== "Escape") return;
      if (on instanceof Element && on.closest("input, select, textarea")) return;
      // The path as it was when the key was pressed: closing the form takes its button away.
      if (drawer.current && event.composedPath().includes(drawer.current)) return;
      onClose();
    };
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, [onClose]);

  const small = "p-1 text-muted hover:text-gold";
  const row = (planner: Planner, inFavourites: boolean) => {
    const name = nameOf(planner);
    if (editing === planner.id) {
      return (
        <EditForm
          planner={planner}
          seasons={seasons}
          onSave={(newName, season) => {
            onEdit(planner.id, newName, season);
            setEditing(null);
            box.current?.focus();
          }}
          onCancel={() => {
            setEditing(null);
            box.current?.focus();
          }}
        />
      );
    }
    const about = [
      planner.ascendancy,
      inFavourites && planner.season,
      isOpen(planner) && "open",
    ].filter(Boolean);
    return (
      <div
        className={`flex items-center gap-1 border-l-2 pl-2 ${
          planner.id === active ? "border-gold bg-gold/10" : "border-transparent hover:border-line"
        }`}
      >
        <button
          type="button"
          aria-label={`Open ${name}`}
          aria-current={planner.id === active || undefined}
          className="min-w-0 flex-1 cursor-pointer py-1 text-left hover:text-gold"
          onClick={() => onOpen(planner.id)}
        >
          <span className="block truncate font-semibold">{name}</span>
          {about.length > 0 && (
            <span className="block truncate text-sm text-muted">{about.join(" · ")}</span>
          )}
        </button>
        <button
          type="button"
          aria-label={`Favourite ${name}`}
          aria-pressed={planner.pinned === true}
          title={planner.pinned ? "Remove from favourites" : "Add to favourites"}
          className={`${small} ${planner.pinned ? "text-gold" : ""}`}
          onClick={() => {
            onPin(planner.id, !planner.pinned);
            // The row moves to another group, and the button with it.
            box.current?.focus();
          }}
        >
          <Pin filled={planner.pinned === true} />
        </button>
        <button
          type="button"
          aria-label={`Edit ${name}`}
          className={`${small} text-sm underline`}
          onClick={() => setEditing(planner.id)}
        >
          Edit
        </button>
        {planners.length > 1 && (
          <button
            type="button"
            aria-label={`${deleting === planner.id ? "Really delete" : "Delete"} ${name}`}
            title={`Delete ${name}`}
            className="p-1 text-muted hover:text-danger"
            onBlur={() => setDeleting(null)}
            // Holding Enter repeats the click, which must not answer "Delete?".
            onKeyDown={(event) => event.repeat && event.preventDefault()}
            onClick={(event) => {
              // The second click of a double click is not an answer to "Delete?".
              if (event.detail > 1) return;
              if (deleting !== planner.id) return setDeleting(planner.id);
              setDeleting(null);
              onDelete(planner.id);
              box.current?.focus();
            }}
          >
            {deleting === planner.id ? <span className="text-danger">Delete?</span> : <Trash />}
          </button>
        )}
      </div>
    );
  };

  return (
    <aside
      ref={drawer}
      role="dialog"
      aria-label="Your builds"
      className="fixed inset-y-0 left-0 z-30 flex w-96 max-w-[92vw] animate-arrive flex-col border-r border-gold bg-surface shadow-[8px_0_30px_rgb(0_0_0/0.7)]"
      onKeyDown={(event) => {
        // The tree listens for keys on the page: none of these are for it.
        event.stopPropagation();
        if (event.key !== "Escape") return;
        if (editing === null) return onClose();
        setEditing(null);
        box.current?.focus();
      }}
    >
      <div aria-hidden className="tiles pointer-events-none absolute inset-0 opacity-[0.05]" />
      <div className="relative border-b border-line p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold text-gold">Your builds</h2>
          <button type="button" className="px-2 text-muted hover:text-gold" onClick={onClose}>
            Close
          </button>
        </div>
        <input
          ref={box}
          autoFocus
          type="search"
          aria-label="Search your builds"
          placeholder="Name, class or season"
          autoComplete="off"
          value={query}
          className="w-full border border-line bg-background px-2 py-1.5"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto p-4">
        {groups.length === 0 && <p className="text-muted">No build matches “{query.trim()}”.</p>}
        {groups.map((group, at) => (
          <section key={`${at}:${group.title}`} aria-label={group.title} className="mb-6">
            <h3 className="mb-2 border-b border-line pb-1 text-lg text-gold">{group.title}</h3>
            {group.classes.map(({ className, planners: own }) => (
              <div key={className} className="mb-3">
                <h4 className="text-sm text-muted">{className}</h4>
                <ul>
                  {own.map((planner) => (
                    <li key={planner.id}>{row(planner, planner.pinned === true)}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </div>
    </aside>
  );
}

/** A season is typed, or picked from those already in use. */
export function SeasonField({
  seasons,
  value,
  onChange,
  className = "w-52",
}: {
  seasons: readonly string[];
  value: string;
  onChange(season: string): void;
  className?: string;
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={id}>Season</label>
      <input
        id={id}
        list={`${id}-known`}
        value={value}
        maxLength={MAX_NAME}
        autoComplete="off"
        placeholder="No season"
        className={`${className} border border-line bg-background p-1`}
        onChange={(event) => onChange(event.target.value)}
      />
      <datalist id={`${id}-known`}>
        {seasons.map((season) => (
          <option key={season} value={season} />
        ))}
      </datalist>
    </>
  );
}

function EditForm({
  planner,
  seasons,
  onSave,
  onCancel,
}: {
  planner: Planner;
  seasons: readonly string[];
  onSave(name: string, season: string): void;
  onCancel(): void;
}) {
  const id = useId();
  const [name, setName] = useState(nameOf(planner));
  const [season, setSeason] = useState(planner.season ?? "");
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.select(), []);
  return (
    <form
      aria-label={`Edit ${nameOf(planner)}`}
      className="my-1 grid grid-cols-[auto_1fr] items-center gap-2 border border-gold p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) onSave(name, season);
      }}
    >
      <label htmlFor={id}>Name</label>
      <input
        ref={first}
        id={id}
        value={name}
        maxLength={MAX_NAME}
        autoComplete="off"
        className="w-full min-w-0 border border-line bg-background p-1"
        onChange={(event) => setName(event.target.value)}
      />
      <SeasonField
        seasons={seasons}
        value={season}
        onChange={setSeason}
        className="w-full min-w-0"
      />
      <p className="col-span-2 flex gap-2">
        <button type="submit" className="btn" disabled={!name.trim()}>
          Save
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </p>
    </form>
  );
}
