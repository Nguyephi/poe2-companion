"use client";

import { usePathname } from "next/navigation";
import { portraitStyle, useBackdrop } from "@/lib/backdrop";
import { useCharacter } from "./character-provider";

/**
 * The class that is open in the Build Planner, or the one locked in Settings, faintly behind every
 * other page. The planner itself has the same portrait in the middle of its map.
 */
export function ClassBackdrop() {
  const { character } = useCharacter();
  const shown = useBackdrop(character?.build.className ?? null);
  if (usePathname() === "/tree" || !shown) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-20 overflow-hidden">
      {/* A new element for each portrait, so that it fades in. */}
      <div
        key={`${shown.className}:${shown.picture}`}
        data-testid="class-backdrop"
        className="class-backdrop"
        style={portraitStyle(shown)}
      />
    </div>
  );
}
