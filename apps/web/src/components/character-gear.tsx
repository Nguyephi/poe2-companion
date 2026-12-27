"use client";

import Link from "next/link";
import { sourceLabel } from "@/lib/synced-label";
import { useEquipped } from "@/lib/use-equipped";
import { useCharacter } from "./character-provider";
import { Equipment } from "./equipment";
import { Panel } from "./panel";

/** The imported character's gear, with the weapon lines PoB2 codes lack filled in from game data. */
export function CharacterGear() {
  const { character } = useCharacter();
  const build = character?.build;
  const equipped = useEquipped(build);

  if (!character || !build) {
    return (
      <Panel>
        <p className="mb-3">
          No character yet. Run the desktop helper and save a build with your character&apos;s gear
          in PoB2 and it appears here by itself, or paste a PoB2 code on{" "}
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
        {`${sourceLabel(source, importedAt)}${source.kind === "pob2-sync" ? ". It updates by itself when you save in PoB2, while the desktop helper runs and this site is open." : "."}`}
      </p>
    </Panel>
  );
}
