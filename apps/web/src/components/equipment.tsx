"use client";

import type { ParsedItem, PobEquippedItem } from "@poe2/items";
import { useEffect, useId, useRef, useState } from "react";
import { gearKind } from "@/lib/gear-kind";
import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import { GearArt, GearArtDefs } from "./gear-art";
import { ItemBreakdown } from "./item-breakdown";
import { Plaque, Watcher } from "./ornaments";

const LEFT = "left-0";
const MIDDLE = "left-1/2 -translate-x-1/2";
const RIGHT = "right-0";

/**
 * Where each slot sits on the slab, as on the game's inventory: left, top, width and height in
 * hundredths of the slab, and which way its tooltip opens.
 */
const SLOTS: [slot: string, at: [number, number, number, number], opens: string][] = [
  ["Weapon 1", [4, 5, 19, 45], LEFT],
  ["Helmet", [40.5, 2.5, 19, 23], MIDDLE],
  ["Amulet", [63, 24.5, 10, 12.5], RIGHT],
  ["Ring 1", [27, 37.5, 10, 12.5], LEFT],
  ["Body Armour", [40.5, 27, 19, 35], MIDDLE],
  ["Ring 2", [63, 37.5, 10, 12.5], RIGHT],
  ["Weapon 2", [77, 5, 19, 45], RIGHT],
  ["Gloves", [18, 51.5, 19, 23], LEFT],
  ["Belt", [40.5, 63.5, 19, 12.5], MIDDLE],
  ["Boots", [63, 51.5, 19, 23], RIGHT],
  ["Flask 1", [23, 76, 10, 22], LEFT],
  ["Charm 1", [36, 81.5, 9, 11.5], LEFT],
  ["Charm 2", [45.5, 81.5, 9, 11.5], MIDDLE],
  ["Charm 3", [55, 81.5, 9, 11.5], RIGHT],
  ["Flask 2", [67, 76, 10, 22], RIGHT],
];

interface SlotProps {
  slot: string;
  item: ParsedItem | undefined;
  opens: string;
  className: string;
  style?: React.CSSProperties;
}

function Slot({ slot, item, opens, className, style }: SlotProps) {
  const [open, setOpen] = useState(false);
  const tooltip = useId();
  const kind = gearKind(slot, item);
  const box = useRef<HTMLLIElement>(null);
  // On the document, so that Escape also closes a tooltip opened by the pointer, and a tap
  // anywhere else one opened by touch.
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const away = (event: PointerEvent) =>
      event.target instanceof Node && !box.current?.contains(event.target) && setOpen(false);
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", away);
    };
  }, [open]);

  if (!item) {
    return (
      <li className={className} style={style}>
        <div className="slot slot-empty relative h-full w-full p-[8%]">
          <div aria-hidden className="tiles absolute inset-0 opacity-10" />
          <GearArt kind={kind} empty />
          <span className="sr-only">{`${slot}: empty`}</span>
        </div>
      </li>
    );
  }

  // The tooltip is inside the hovered element, so the pointer can move onto it.
  return (
    <li
      ref={box}
      className={`${className} ${open ? "z-20" : ""}`}
      style={style}
      // A finger has no hover: it opens the tooltip with a tap, and may then scroll it.
      onPointerEnter={(event) => event.pointerType !== "touch" && setOpen(true)}
      onPointerLeave={(event) => event.pointerType !== "touch" && setOpen(false)}
    >
      <button
        type="button"
        aria-label={`${slot}: ${itemName(item)}`}
        aria-describedby={open ? tooltip : undefined}
        className={`slot block h-full w-full cursor-pointer p-[8%] ${rarityClass(item.rarity)}`}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        <GearArt kind={kind} />
      </button>
      {open && (
        <div
          id={tooltip}
          role="tooltip"
          className={`absolute top-full z-20 w-72 pt-1 text-base ${opens} max-sm:fixed max-sm:inset-x-2 max-sm:top-auto max-sm:bottom-2 max-sm:max-h-[60dvh] max-sm:w-auto max-sm:translate-x-0 max-sm:overflow-y-auto`}
        >
          <ItemBreakdown item={item} />
        </div>
      )}
    </li>
  );
}

export function Equipment({ equipped }: { equipped: PobEquippedItem[] }) {
  const items = new Map(equipped.map((entry) => [entry.slot, entry.item]));
  const placed = new Set(SLOTS.map(([slot]) => slot));
  // Anything else PoB can equip (such as a third ring) is still shown, under the slab.
  const more = [...items.keys()].filter((slot) => !placed.has(slot));

  return (
    <div className="mx-auto max-w-2xl">
      <GearArtDefs />
      <Plaque>Equipped</Plaque>
      <div className="slab relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <Watcher className="absolute top-[1%] left-[21%] h-[52%] opacity-70" />
          <Watcher className="absolute top-[1%] right-[21%] h-[52%] -scale-x-100 opacity-70" />
          <Watcher className="absolute top-[53%] left-[-1%] h-[62%] opacity-45" />
          <Watcher className="absolute top-[53%] right-[-1%] h-[62%] -scale-x-100 opacity-45" />
        </div>
        <ul aria-label="Equipped gear" className="relative aspect-[10/9.7]">
          {SLOTS.map(([slot, [left, top, width, height], opens]) => (
            <Slot
              key={slot}
              slot={slot}
              item={items.get(slot)}
              opens={opens}
              className="absolute"
              style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
            />
          ))}
        </ul>
      </div>
      {more.length > 0 && (
        <ul aria-label="More equipped gear" className="mt-3 flex flex-wrap gap-2">
          {more.map((slot) => (
            <Slot
              key={slot}
              slot={slot}
              item={items.get(slot)}
              opens={LEFT}
              className="relative h-16 w-16"
            />
          ))}
        </ul>
      )}
    </div>
  );
}
