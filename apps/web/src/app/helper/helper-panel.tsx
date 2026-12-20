"use client";

import Link from "next/link";
import { HelperStatus } from "@/components/helper-status";
import { Keys } from "@/components/keys";
import { PageHeading } from "@/components/page-heading";
import { useHelperFeed } from "@/lib/use-helper-feed";

const ignore = () => undefined;

export function HelperPanel() {
  // Only the status matters here; captured items show on the loot advisor.
  const connected = useHelperFeed(ignore);

  return (
    <>
      <PageHeading title="Helper">
        A small Windows program that sends the item you are pointing at to this site.
      </PageHeading>
      <div className="mb-8 rounded border border-line bg-surface p-4">
        <HelperStatus connected={connected} />
      </div>

      <h2 className="mb-3 text-xl font-semibold">Run it</h2>
      <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 marker:text-gold">
        <li>
          Start the website from the project folder: <code className="text-gold">pnpm dev</code>
        </li>
        <li>
          In a second terminal, start the helper: <code className="text-gold">pnpm helper:dev</code>
        </li>
        <li>
          Open the{" "}
          <Link href="/loot" className="text-gold underline underline-offset-4">
            loot advisor
          </Link>{" "}
          and keep it open.
        </li>
        <li>
          With Path of Exile 2 focused, hover an item and press <Keys combo="Ctrl+D" />.
        </li>
      </ol>

      <h2 className="mt-8 mb-3 text-xl font-semibold">Good to know</h2>
      <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 marker:text-gold">
        <li>
          Ctrl+D is the default. Change it in Settings, opened from the helper&apos;s tray icon.
        </li>
        <li>While the helper runs, its hotkey does nothing else in other programs.</li>
        <li>Each press sends one copy command to the game, then puts your clipboard back.</li>
      </ul>
    </>
  );
}
