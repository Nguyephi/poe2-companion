"use client";

import type { ParsedItem } from "@poe2/items";
import { useState } from "react";
import { annotateEquipped, annotateIncoming, isSameItem, slotsFor } from "@/lib/compare";
import { itemName } from "@/lib/item-name";
import { useCharacter } from "./character-provider";
import { ItemBreakdown } from "./item-breakdown";

/**
 * The captured item. With a character imported, hovering it (or focusing it with the keyboard)
 * shows what is equipped in the same slot as a tooltip, its lines coloured against this item.
 * Without a character, or for an item class with no slot, it is just the item.
 */
export function Appraisal({ item }: { item: ParsedItem }) {
  const { character } = useCharacter();
  const [comparing, setComparing] = useState(false);
  const slots = slotsFor(item.itemClass);
  if (!character || slots.length === 0) return <ItemBreakdown item={item} />;

  const worn = slots.map((slot) => ({
    slot,
    item: character.build.equipped.find((entry) => entry.slot === slot)?.item,
  }));
  if (worn.some((entry) => entry.item && isSameItem(item, entry.item))) {
    return (
      <div className="flex flex-col items-center gap-2">
        <p className="border border-line bg-surface px-3 py-1 font-semibold text-gold">Equipped</p>
        <ItemBreakdown item={item} />
      </div>
    );
  }

  const filled = worn.flatMap(({ slot, item: other }) => (other ? [{ slot, item: other }] : []));
  const empty = worn.filter((entry) => !entry.item).map((entry) => entry.slot);
  // Only a two-handed weapon compares with Weapon 1 alone.
  const offHand =
    slots.join() === "Weapon 1"
      ? character.build.equipped.find((entry) => entry.slot === "Weapon 2")?.item
      : undefined;

  const showing = comparing && filled.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`grid items-stretch gap-3 ${showing ? (filled.length > 1 ? "md:grid-cols-3" : "sm:grid-cols-2") : ""}`}
      >
        <div className="flex flex-col [&>article]:flex-1">
          {showing && <p className="mb-1 text-center text-sm text-muted">New item</p>}
          <ItemBreakdown
            item={item}
            against={
              // With two equipped items the new one would read differently against each.
              showing && filled.length === 1 ? annotateIncoming(filled[0]!.item, item) : undefined
            }
          />
        </div>
        {showing &&
          filled.map((entry) => (
            <div key={entry.slot} className="flex flex-col [&>article]:flex-1">
              <p className="mb-1 text-center text-sm text-muted">{`Equipped: ${entry.slot}`}</p>
              <ItemBreakdown item={entry.item} against={annotateEquipped(entry.item, item)} />
            </div>
          ))}
      </div>

      {filled.length > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            className="btn"
            aria-pressed={comparing}
            onClick={() => setComparing((on) => !on)}
          >
            {comparing ? "Hide comparison" : "Compare with equipped"}
          </button>
        </div>
      )}

      <div className="text-sm text-muted">
        {filled.length > 0 && (
          <p>
            Compare shows what you have equipped beside this item. On the equipped item, green means
            the new item would improve that stat, red that it would make it worse, with the change,
            and gray is a stat the other item does not have.
          </p>
        )}
        {item.unidentified && <p>Unidentified: its modifiers are not known yet.</p>}
        {empty.length > 0 && <p>{`Nothing equipped in ${empty.join(", ")}.`}</p>}
        {offHand && (
          <p>{`A two-handed weapon would also replace ${itemName(offHand)} (Weapon 2), which is not counted here.`}</p>
        )}
        <p>
          An estimate from the modifier lines and armour, evasion and energy shield. It does not
          cover weapon damage, attack speed or other base stats, requirements, sockets, or what a
          change does to your character. It cannot tell what kind of item is in a weapon slot.
        </p>
      </div>
    </div>
  );
}
