import type { Metadata } from "next";
import { ItemInspector } from "@/components/item-inspector";

export const metadata: Metadata = { title: "Item parser · POE2 Companion" };

export default function ItemPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <h1 className="mb-2 text-2xl font-semibold">Item parser</h1>
      <p className="mb-4 text-zinc-600 dark:text-zinc-400">
        Run the desktop helper, hover an item in game and press its hotkey. The item shows here
        without reloading the page.
      </p>
      <ItemInspector />
    </main>
  );
}
