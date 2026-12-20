"use client";

import { parseItem } from "@poe2/items";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ItemBreakdown } from "./item-breakdown";

const never = () => () => undefined;

/** True inside the desktop helper's overlay. */
const useInHelper = () =>
  useSyncExternalStore(
    never,
    () => Boolean(window.poe2Helper),
    () => false,
  );

export function ItemInspector() {
  const [text, setText] = useState("");
  const inHelper = useInHelper();
  const item = text.trim() ? parseItem(text) : null;

  useEffect(() => window.poe2Helper?.onItem(setText), []);

  return (
    <div className="flex flex-col gap-4">
      {inHelper && (
        // The overlay has no title bar, so this strip is what you drag to move it.
        <div
          data-testid="drag-bar"
          className="fixed inset-x-0 top-0 cursor-move select-none bg-zinc-800 py-1 text-center text-xs text-zinc-300"
          style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
        >
          POE2 Companion · Alt+Shift+D hides
        </div>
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
      {item && <ItemBreakdown item={item} />}
    </div>
  );
}
