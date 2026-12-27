import type { Metadata } from "next";
import { PassiveTreeViewer } from "@/components/passive-tree";

export const metadata: Metadata = { title: "Passive tree" };

/** Straight to the tree: the title is there for screen readers only. */
export default function TreePage() {
  return (
    <div data-wide>
      <h1 className="sr-only">Passive tree</h1>
      <PassiveTreeViewer />
    </div>
  );
}
