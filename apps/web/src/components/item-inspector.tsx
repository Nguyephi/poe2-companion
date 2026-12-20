"use client";

import { parseItem, type ParsedItem } from "@poe2/items";
import { useRef, useState, useSyncExternalStore } from "react";
import { useHelperFeed } from "@/lib/use-helper-feed";
import { useHelperPreference } from "@/lib/use-helper-preference";
import { useItemAlert } from "@/lib/use-item-alert";
import { ItemBreakdown } from "./item-breakdown";

const HISTORY = 10;

interface Capture {
  id: number;
  item: ParsedItem;
}

const never = () => () => undefined;

/** True inside the desktop helper's overlay. */
const useInOverlay = () =>
  useSyncExternalStore(
    never,
    () => Boolean(window.poe2Helper),
    () => false,
  );

const itemName = (item: ParsedItem) => item.name ?? item.baseType ?? "Unnamed item";

export function ItemInspector() {
  const [text, setText] = useState("");
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const nextId = useRef(0);
  const inOverlay = useInOverlay();
  const alerts = useItemAlert();
  const [helperOn, setHelperOn] = useHelperPreference();
  const listening = inOverlay || helperOn;

  const connected = useHelperFeed(helperOn, (captured) => {
    const item = parseItem(captured);
    if (!item.itemClass) return;
    const id = ++nextId.current;
    setCaptures((previous) => [{ id, item }, ...previous].slice(0, HISTORY));
    setChosen(null);
    alerts.alert(itemName(item));
  });

  const shown = captures.find((c) => c.id === chosen) ?? captures[0];
  const pasted = text.trim() ? parseItem(text) : null;

  return (
    <div className="flex flex-col gap-4">
      {inOverlay && (
        // The overlay has no title bar, so this strip is what you drag to move it.
        <div
          data-testid="drag-bar"
          className="fixed inset-x-0 top-0 cursor-move select-none bg-zinc-800 py-1 text-center text-xs text-zinc-300"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          POE2 Companion · Alt+Shift+D hides
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {!inOverlay && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={helperOn}
              onChange={(event) => setHelperOn(event.target.checked)}
            />
            Connect to the desktop helper
          </label>
        )}
        {listening && (
          <p role="status" className="flex items-center gap-2">
            <span
              aria-hidden
              className={`size-2 rounded-full ${connected ? "bg-green-500" : "bg-zinc-400"}`}
            />
            {connected ? "Helper connected" : "Helper not running"}
          </p>
        )}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={alerts.enabled}
            onChange={(event) => alerts.setEnabled(event.target.checked)}
          />
          Alert me on new items
        </label>
      </div>

      {shown && (
        <>
          <section aria-label="Latest capture">
            <ItemBreakdown item={shown.item} />
          </section>
          <section aria-label="Recent items">
            <h3 className="mb-1 font-semibold">Recent items</h3>
            <ol className="flex flex-col gap-1">
              {captures.map((capture) => (
                <li key={capture.id}>
                  <button
                    type="button"
                    aria-current={capture.id === shown.id}
                    className="cursor-pointer text-left underline-offset-4 hover:underline aria-[current=true]:font-semibold"
                    onClick={() => setChosen(capture.id)}
                  >
                    {itemName(capture.item)}
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <label className="flex flex-col gap-1 font-medium">
        Item text
        <textarea
          className="min-h-48 w-full rounded border border-zinc-300 bg-transparent p-2 font-mono text-sm dark:border-zinc-700"
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
        />
      </label>
      {pasted && <ItemBreakdown item={pasted} />}
    </div>
  );
}
