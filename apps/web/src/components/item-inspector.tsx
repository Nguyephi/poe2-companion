"use client";

import { parseItem, type ParsedItem } from "@poe2/items";
import { useRef, useState } from "react";
import { useHelperFeed } from "@/lib/use-helper-feed";
import { useItemAlert } from "@/lib/use-item-alert";
import { ItemBreakdown } from "./item-breakdown";

const HISTORY = 10;

interface Capture {
  id: number;
  item: ParsedItem;
}

const itemName = (item: ParsedItem) => item.name ?? item.baseType ?? "Unnamed item";

export function ItemInspector() {
  const [captures, setCaptures] = useState<Capture[]>([]);
  /** The capture in the breakdown: the newest one, unless an earlier one was reopened. */
  const [shownId, setShownId] = useState<number | null>(null);
  const nextId = useRef(0);
  const alerts = useItemAlert();

  // Only updates what is on the page: it never takes focus or brings the tab forward.
  const connected = useHelperFeed((captured) => {
    const item = parseItem(captured);
    if (!item.itemClass) return;
    const capture = { id: ++nextId.current, item };
    setCaptures((previous) => [capture, ...previous].slice(0, HISTORY));
    setShownId(capture.id);
    alerts.alert(itemName(item));
  });

  const shown = captures.find((capture) => capture.id === shownId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p role="status" className="flex items-center gap-2">
          <span
            aria-hidden
            className={`size-2 rounded-full ${connected ? "bg-green-500" : "bg-zinc-400"}`}
          />
          {connected ? "Helper connected" : "Helper not running. Start it from the tray"}
        </p>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={alerts.enabled}
            onChange={(event) => alerts.setEnabled(event.target.checked)}
          />
          Alert me on new items
        </label>
      </div>

      {shown ? (
        <ItemBreakdown item={shown.item} />
      ) : (
        <p className="text-zinc-600 dark:text-zinc-400">
          No item yet. Hover an item in game and press the helper hotkey (Alt+Shift+D by default).
        </p>
      )}
      {captures.length > 0 && (
        <section aria-label="Recent items">
          <h3 className="mb-1 font-semibold">Recent items</h3>
          <ol className="flex flex-col gap-1">
            {captures.map((capture) => (
              <li key={capture.id}>
                <button
                  type="button"
                  aria-current={capture.id === shownId}
                  className="cursor-pointer text-left underline-offset-4 hover:underline aria-[current=true]:font-semibold"
                  onClick={() => setShownId(capture.id)}
                >
                  {itemName(capture.item)}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
