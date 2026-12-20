"use client";

import { parseItem, type ParsedItem } from "@poe2/items";
import { useRef, useState } from "react";
import { useHelperFeed } from "@/lib/use-helper-feed";
import { useHelperPreference } from "@/lib/use-helper-preference";
import { useItemAlert } from "@/lib/use-item-alert";
import { ItemBreakdown } from "./item-breakdown";

const HISTORY = 10;

interface Capture {
  id: number;
  text: string;
  item: ParsedItem;
}

const itemName = (item: ParsedItem) => item.name ?? item.baseType ?? "Unnamed item";

export function ItemInspector() {
  const [text, setText] = useState("");
  const [captures, setCaptures] = useState<Capture[]>([]);
  /** The history entry in the paste box, or null once it is edited by hand. */
  const [shown, setShown] = useState<number | null>(null);
  const nextId = useRef(0);
  const alerts = useItemAlert();
  const [helperOn, setHelperOn] = useHelperPreference();

  function show(capture: Capture) {
    setText(capture.text);
    setShown(capture.id);
  }

  // Only updates what is on the page: it never takes focus or brings the tab forward.
  const connected = useHelperFeed(helperOn, (captured) => {
    const item = parseItem(captured);
    if (!item.itemClass) return;
    const capture = { id: ++nextId.current, text: captured, item };
    setCaptures((previous) => [capture, ...previous].slice(0, HISTORY));
    show(capture);
    alerts.alert(itemName(item));
  });

  const parsed = text.trim() ? parseItem(text) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={helperOn}
            onChange={(event) => setHelperOn(event.target.checked)}
          />
          Connect to the desktop helper
        </label>
        {helperOn && (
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

      <label className="flex flex-col gap-1 font-medium">
        Item text
        <textarea
          className="min-h-48 w-full rounded border border-zinc-300 bg-transparent p-2 font-mono text-sm dark:border-zinc-700"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setShown(null);
          }}
          spellCheck={false}
        />
      </label>
      {parsed && <ItemBreakdown item={parsed} />}
      {captures.length > 0 && (
        <section aria-label="Recent items">
          <h3 className="mb-1 font-semibold">Recent items</h3>
          <ol className="flex flex-col gap-1">
            {captures.map((capture) => (
              <li key={capture.id}>
                <button
                  type="button"
                  aria-current={capture.id === shown}
                  className="cursor-pointer text-left underline-offset-4 hover:underline aria-[current=true]:font-semibold"
                  onClick={() => show(capture)}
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
