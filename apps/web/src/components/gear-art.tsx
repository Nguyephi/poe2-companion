import Image from "next/image";
import type { GearKind } from "@/lib/gear-kind";

/**
 * Our own picture for a gear slot, one for each kind of item: it shows what sort of thing is worn,
 * not the item's own picture. Made by `art/render-art.mjs`. An empty slot shows it as a faint shadow.
 */
export function GearArt({ kind, empty = false }: { kind: GearKind; empty?: boolean }) {
  return (
    <Image
      alt=""
      data-kind={kind}
      src={`/art/${kind}.webp`}
      width={260}
      height={260}
      unoptimized
      className={`h-full w-full object-contain ${empty ? "opacity-15 grayscale" : "drop-shadow-[0_4px_5px_rgb(0_0_0/0.9)]"}`}
    />
  );
}
