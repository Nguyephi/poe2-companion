import type { PobBuild, PobEquippedItem } from "@poe2/items";
import { useMemo } from "react";
import { useWeaponLines, withLines } from "./use-weapon-lines";

const WEAPON_SLOTS = new Set(["Weapon 1", "Weapon 2"]);

/** A build's gear, with the weapon class and lines PoB2 codes lack filled in from game data. */
export function useEquipped(build: PobBuild | undefined): PobEquippedItem[] {
  const weapons = useMemo(
    () => (build?.equipped ?? []).filter((entry) => WEAPON_SLOTS.has(entry.slot)),
    [build],
  );
  const lines = useWeaponLines(
    weapons.map((entry) => entry.item),
    weapons.length > 0,
  );
  return useMemo(
    () =>
      (build?.equipped ?? []).map((entry) => {
        const at = weapons.indexOf(entry);
        const line = at === -1 ? null : lines[at];
        if (!line) return entry;
        const item = withLines(entry.item, line);
        return { ...entry, item: { ...item, itemClass: item.itemClass ?? line.itemClass } };
      }),
    [build, weapons, lines],
  );
}
