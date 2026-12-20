"use client";

import Link from "next/link";
import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import { useHelper } from "./helper-provider";

/** In the header: whether the helper is connected, and the last item, on every page. */
export function LastCapture() {
  const { connected, captures } = useHelper();
  const item = captures[0]?.item;
  const state = connected ? "Helper connected" : "Helper not running";
  const name = item ? itemName(item) : "No item yet";

  return (
    <Link
      href="/loot"
      aria-label={`${state}. ${name}`}
      title={state}
      className="flex min-w-0 items-center gap-2 text-sm hover:underline"
    >
      <span
        aria-hidden
        className={`size-2 shrink-0 rounded-full ${connected ? "bg-green-500" : "border border-muted"}`}
      />
      <span className={`max-w-48 truncate ${item ? rarityClass(item.rarity) : "text-muted"}`}>
        {name}
      </span>
    </Link>
  );
}
