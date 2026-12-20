import type { Metadata } from "next";
import { ItemInspector } from "@/components/item-inspector";
import { PageHeading } from "@/components/page-heading";

export const metadata: Metadata = { title: "Loot advisor" };

export default function LootPage() {
  return (
    <>
      <PageHeading title="Loot advisor">
        Run the desktop helper, hover an item in game and press its hotkey. The item shows here
        without reloading the page. Comparing it with your equipped gear is coming soon.
      </PageHeading>
      <ItemInspector />
    </>
  );
}
