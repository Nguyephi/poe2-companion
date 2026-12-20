"use client";

import { parseItem } from "@poe2/items";
import { useState } from "react";
import { ItemBreakdown } from "./item-breakdown";

export function ItemInspector() {
  const [text, setText] = useState("");
  const item = text.trim() ? parseItem(text) : null;

  return (
    <div className="flex flex-col gap-4">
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
