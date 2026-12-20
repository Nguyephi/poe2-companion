"use client";

import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import { useHelper } from "./helper-provider";
import { HelperStatus } from "./helper-status";
import { ItemBreakdown } from "./item-breakdown";

export function ItemInspector() {
  const { connected, captures, shown, show } = useHelper();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <HelperStatus connected={connected} />
      </div>

      {shown ? (
        <ItemBreakdown key={shown.fingerprint} item={shown.item} />
      ) : (
        <p className="text-muted">
          No item yet. Hover an item in game and press the helper hotkey (Ctrl+D by default).
        </p>
      )}
      {captures.length > 0 && (
        <section aria-label="Recent items">
          <h3 className="mb-1 font-semibold">Recent items</h3>
          <ol className="flex flex-col gap-1">
            {captures.map((capture) => (
              <li key={capture.fingerprint}>
                <button
                  type="button"
                  aria-current={capture === shown}
                  className={`cursor-pointer text-left underline-offset-4 hover:underline aria-[current=true]:font-semibold ${rarityClass(capture.item.rarity)}`}
                  onClick={() => show(capture.fingerprint)}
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
