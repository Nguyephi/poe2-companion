import Link from "next/link";
import { Keys } from "@/components/keys";

const SECTIONS = [
  [
    "/loot",
    "Loot identifier",
    "See every modifier, tier and roll range of the item you just checked.",
  ],
  ["/builds", "Builds", "Search builds by what you want to play. Coming soon."],
  ["/tree", "Passive tree", "Plan passive nodes and watch your numbers change. Coming soon."],
] as const;

export default function Home() {
  return (
    <>
      <h1 className="text-4xl font-semibold sm:text-5xl">
        Hover an item.
        <br />
        Press <Keys combo="Ctrl+D" />
      </h1>
      <p className="mt-5 max-w-prose text-lg text-muted">
        The desktop helper copies the item you are pointing at, and it appears in your browser
        without taking you out of the game.
      </p>
      <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link
          href="/loot"
          className="rounded bg-gold px-4 py-2 font-semibold text-background transition-opacity hover:opacity-90"
        >
          Open the loot identifier
        </Link>
        <Link href="/helper" className="text-gold underline underline-offset-4">
          Set up the helper
        </Link>
      </p>

      <ul className="mt-12 divide-y divide-line border-y border-line">
        {SECTIONS.map(([href, name, what]) => (
          <li key={href} className="py-4">
            <h2 className="text-xl font-semibold">
              <Link href={href} className="hover:text-gold">
                {name}
              </Link>
            </h2>
            <p className="text-muted">{what}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Loading your character from your account is not possible yet: Grinding Gear Games is not
        accepting new app registrations.
      </p>
    </>
  );
}
