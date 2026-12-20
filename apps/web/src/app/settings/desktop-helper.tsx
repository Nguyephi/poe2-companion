"use client";

import Link from "next/link";
import { useHelper } from "@/components/helper-provider";
import { HelperStatus } from "@/components/helper-status";
import { Keys } from "@/components/keys";
import { Panel } from "@/components/panel";

export function DesktopHelper() {
  const { connected } = useHelper();

  return (
    <section aria-labelledby="desktop-helper">
      <Panel>
        <h2 id="desktop-helper" className="mb-2 text-xl font-semibold text-gold">
          Desktop helper
        </h2>
        <p className="mb-3 max-w-prose text-muted">
          A small Windows program that sends the item you are pointing at to this site.
        </p>
        <HelperStatus connected={connected} />

        <h3 className="mt-6 mb-3 text-lg font-semibold">Run it</h3>
        <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 marker:text-gold">
          <li>
            Start the website from the project folder: <code className="text-gold">pnpm dev</code>
          </li>
          <li>
            In a second terminal, start the helper:{" "}
            <code className="text-gold">pnpm helper:dev</code>
          </li>
          <li>Keep this site open in a browser tab, on any page.</li>
          <li>
            With Path of Exile 2 focused, hover an item and press <Keys combo="Ctrl+D" />. It shows
            in the{" "}
            <Link href="/loot" className="text-gold underline underline-offset-4">
              loot appraisal
            </Link>
            .
          </li>
        </ol>

        <h3 className="mt-6 mb-3 text-lg font-semibold">Good to know</h3>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 marker:text-gold">
          <li>
            Ctrl+D is the default. To change the hotkey or port, open Settings from the
            helper&apos;s tray icon.
          </li>
          <li>While the helper runs, its hotkey does nothing else in other programs.</li>
          <li>Each press sends one copy command to the game, then puts your clipboard back.</li>
        </ul>
      </Panel>
    </section>
  );
}
