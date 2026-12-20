import type { Metadata } from "next";
import { ItemInspector } from "@/components/item-inspector";

export const metadata: Metadata = { title: "Item parser · POE2 Companion" };

export default function ItemPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <h1 className="mb-2 text-2xl font-semibold">Item parser</h1>
      <p className="mb-4 text-zinc-600 dark:text-zinc-400">
        Hover an item in game, press Ctrl+C or Ctrl+Alt+C, then paste it below. Or run the desktop
        helper, tick Connect, and press its hotkey (Alt+Shift+D) in game.
      </p>
      <ItemInspector />
    </main>
  );
}
