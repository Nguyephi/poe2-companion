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
      {/* Wider than the rest of the site, with room left at the sides to scroll the page. */}
      <div className="relative left-1/2 w-[max(100%,min(100rem,calc(100vw-8rem)))] -translate-x-1/2">
        <PassiveTreeViewer />
      </div>
    </>
  );
}
