"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useWeaponLines, withLines } from "@/lib/use-weapon-lines";
import { useCharacter } from "./character-provider";
import { Equipment } from "./equipment";
import { Panel } from "./panel";

const WEAPON_SLOTS = new Set(["Weapon 1", "Weapon 2"]);

/** The imported character's gear, with the weapon lines PoB2 codes lack filled in from game data. */
export function CharacterGear() {
  const { character } = useCharacter();
  const build = character?.build;
  const weapons = useMemo(
    () => (build?.equipped ?? []).filter((entry) => WEAPON_SLOTS.has(entry.slot)),
    [build],
  );
  const lines = useWeaponLines(
    weapons.map((entry) => entry.item),
    weapons.length > 0,
  );
  const equipped = useMemo(
    () =>
      (build?.equipped ?? []).map((entry) => {
        const at = weapons.indexOf(entry);
        return at === -1 ? entry : { ...entry, item: withLines(entry.item, lines[at]) };
      }),
    [build, weapons, lines],
  );

  if (!character || !build) {
    return (
      <Panel>
        <p className="mb-3">
          No character yet. Run the desktop helper and save a build in PoB2 and it appears here by
          itself, or paste a PoB2 code on{" "}
          <Link href="/" className="underline">
            Home
          </Link>
          .
        </p>
      </Panel>
    );
  }

  const facts = [
    ["Class", build.className],
    ["Ascendancy", build.ascendancy],
    ["Level", build.level],
    ["League", build.league],
    ["Main skill", build.mainSkill],
  ].filter(([, value]) => value !== null);
  const { source, importedAt } = character;

  return (
    <Panel>
      <dl className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-sm text-muted">{name}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <Equipment equipped={equipped} />
      <p className="mt-5 text-sm text-muted">
        {source.kind === "pob2-sync"
          ? `Synced from PoB2: ${source.name}, saved ${new Date(source.savedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}. It updates by itself when you save in PoB2, while the desktop helper runs.`
          : `Imported on ${new Date(importedAt).toLocaleDateString(undefined, { dateStyle: "long" })}.`}
      </p>
    </Panel>
  );
}
