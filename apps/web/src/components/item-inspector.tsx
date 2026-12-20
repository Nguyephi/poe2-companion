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
          <h3 className="mb-2 font-semibold text-gold">Recent items</h3>
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {captures.map((capture) => (
              <li key={capture.fingerprint}>
                <button
                  type="button"
                  aria-current={capture === shown}
                  className={`slot flex min-h-20 w-full cursor-pointer items-center justify-center p-2 text-center text-sm leading-tight break-words aria-[current=true]:font-semibold ${rarityClass(capture.item.rarity)}`}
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
