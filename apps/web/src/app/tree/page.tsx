import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Passive tree" };

export default function TreePage() {
  return (
    <ComingSoon
      title="Passive tree"
      summary="Plan your passives on the full tree."
      plans={[
        "Draw the tree from the official export, with pan and zoom.",
        "Allocate and remove nodes, and highlight the nodes a build uses.",
        "Show your stats changing as you go, and export a .build file for the in-game planner.",
      ]}
    />
  );
}
