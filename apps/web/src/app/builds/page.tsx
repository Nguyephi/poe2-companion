import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Builds" };

export default function BuildsPage() {
  return (
    <ComingSoon
      title="Builds"
      summary="Find a build by describing what you want to play."
      plans={[
        "Take a prompt and tag filters, and return ranked builds.",
        "Rate each build for endgame, mobbing, bossing, crowd control and status effects, with numbers from our own engine.",
        "Open a result in the viewer, change its passives and gear, and recalculate as you edit.",
      ]}
    />
  );
}
