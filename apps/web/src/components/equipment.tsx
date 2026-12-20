"use client";

import type { ParsedItem, PobEquippedItem } from "@poe2/items";
import { useEffect, useId, useState } from "react";
import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import { ItemBreakdown } from "./item-breakdown";

/** Where each slot sits, as on the game's character screen, and which way its tooltip opens. */
const BODY = [
  ["Weapon 1", "col-start-1 row-start-2", "left-0"],
  ["Helmet", "col-start-3 row-start-1", "left-1/2 -translate-x-1/2"],
  ["Amulet", "col-start-4 row-start-1", "right-0"],
  ["Ring 1", "col-start-2 row-start-2", "left-0"],
  ["Body Armour", "col-start-3 row-start-2", "left-1/2 -translate-x-1/2"],
  ["Ring 2", "col-start-4 row-start-2", "right-0"],
  ["Weapon 2", "col-start-5 row-start-2", "right-0"],
  ["Gloves", "col-start-2 row-start-3", "left-0"],
  ["Belt", "col-start-3 row-start-3", "left-1/2 -translate-x-1/2"],
  ["Boots", "col-start-4 row-start-3", "right-0"],
] as const;

const BENEATH = ["Flask 1", "Charm 1", "Charm 2", "Charm 3", "Flask 2"];
const COLUMNS = ["col-start-1", "col-start-2", "col-start-3", "col-start-4", "col-start-5"];
/** By column in the row beneath. */
const OPENS = ["left-0", "left-0", "left-1/2 -translate-x-1/2", "right-0", "right-0"];

interface SlotProps {
  slot: string;
  item: ParsedItem | undefined;
  place?: string;
  opens: string;
}

function Slot({ slot, item, place = "", opens }: SlotProps) {
  const [open, setOpen] = useState(false);
  const tooltip = useId();
  const square = "flex aspect-square w-full items-center justify-center p-1 text-center";
  // On the document, so that Escape also closes a tooltip opened by the pointer.
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  const text = "text-[0.55rem] leading-tight break-words sm:text-xs";

  if (!item) {
    return (
      <li className={place}>
        <div className={`${square} ${text} border border-dashed border-line text-muted`}>
          <span aria-hidden>{slot}</span>
          <span className="sr-only">{`${slot}: empty`}</span>
        </div>
      </li>
    );
  }

  // The tooltip is inside the hovered element, so the pointer can move onto it.
  return (
    <li
      className={`relative ${place}`}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`${slot}: ${itemName(item)}`}
        aria-describedby={open ? tooltip : undefined}
        className={`slot ${square} ${text} cursor-pointer ${rarityClass(item.rarity)}`}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        <span className="min-w-0">{itemName(item)}</span>
      </button>
      {open && (
        <div
          id={tooltip}
          role="tooltip"
          className={`absolute top-full z-20 w-72 max-w-[85vw] pt-1 text-base ${opens}`}
        >
          <ItemBreakdown item={item} />
        </div>
      )}
    </li>
  );
}

export function Equipment({ equipped }: { equipped: PobEquippedItem[] }) {
  const items = new Map(equipped.map((entry) => [entry.slot, entry.item]));
  const placed = new Set<string>([...BODY.map(([slot]) => slot), ...BENEATH]);
  // Anything else PoB can equip (such as a third ring) is still shown, in the row beneath.
  const beneath = [...BENEATH, ...[...items.keys()].filter((slot) => !placed.has(slot))];

  return (
    <ul aria-label="Equipped gear" className="mx-auto grid max-w-xl grid-cols-5 gap-1 sm:gap-2">
      {BODY.map(([slot, place, opens]) => (
        <Slot key={slot} slot={slot} item={items.get(slot)} place={place} opens={opens} />
      ))}
      {beneath.map((slot, index) => (
        <Slot
          key={slot}
          slot={slot}
          item={items.get(slot)}
          place={`mt-3 ${index < 5 ? "row-start-4" : "row-start-5"} ${COLUMNS[index % 5] ?? ""}`}
          opens={OPENS[index % 5] ?? "left-0"}
        />
      ))}
    </ul>
  );
}
