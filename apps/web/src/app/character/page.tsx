import type { Metadata } from "next";
import { CharacterGear } from "@/components/character-gear";
import { PageHeading } from "@/components/page-heading";

export const metadata: Metadata = { title: "Equipped gear" };

export default function CharacterPage() {
  return (
    <>
      <PageHeading title="Equipped gear">
        Your character as it stands in PoB2, laid out like the game&apos;s character screen. Hover
        or focus an item to read it.
      </PageHeading>
      <CharacterGear />
    </>
  );
}
