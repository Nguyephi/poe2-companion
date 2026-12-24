import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { PassiveTreeViewer } from "@/components/passive-tree";

export const metadata: Metadata = { title: "Passive tree" };

export default function TreePage() {
  return (
    <>
      <PageHeading title="Passive tree">
        Hover a node to read it. In a planner tab, click a node to allocate the way to it and click
        it again to remove it. Drag to move and scroll to zoom.
      </PageHeading>
      {/* Wider than the rest of the site: the map needs the room. */}
      <div className="ml-[calc(50%-50vw+1rem)] w-[calc(100vw-2rem)]">
        <PassiveTreeViewer />
      </div>
    </>
  );
}
