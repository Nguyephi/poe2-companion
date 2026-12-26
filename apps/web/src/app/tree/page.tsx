import type { Metadata } from "next";
import { PassiveTreeViewer } from "@/components/passive-tree";

export const metadata: Metadata = { title: "Build Planner" };

/** Straight to the tree: the title is there for screen readers only. */
export default function TreePage() {
  return (
    <div data-wide>
      <h1 className="sr-only">Build Planner</h1>
      <PassiveTreeViewer />
    </div>
  );
}
