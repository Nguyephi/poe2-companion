import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { PassiveTreeViewer } from "@/components/passive-tree";

export const metadata: Metadata = { title: "Passive tree" };

export default function TreePage() {
  return (
    <>
      <PageHeading title="Passive tree">
        The whole tree. Search for what you want and the matching nodes light up; drag to move and
        scroll to zoom. Allocated nodes are drawn in gold: click a node to allocate the way to it,
        click it again to remove it.
      </PageHeading>
      <PassiveTreeViewer />
    </>
  );
}
