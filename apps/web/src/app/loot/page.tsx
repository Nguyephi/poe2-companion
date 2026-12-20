import type { Metadata } from "next";
import { ItemInspector } from "@/components/item-inspector";
import { PageHeading } from "@/components/page-heading";

export const metadata: Metadata = { title: "Loot appraisal" };

export default function LootPage() {
  return (
    <>
      <PageHeading title="Loot appraisal">
        Run the desktop helper, hover an item in game and press its hotkey. The item shows here
        without reloading the page. With a character imported on Home, it is compared with what you
        have equipped.
      </PageHeading>
      <ItemInspector />
    </>
  );
}
