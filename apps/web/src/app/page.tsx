import Link from "next/link";
import { Watcher } from "@/components/ornaments";
import { MyCharacter } from "@/components/my-character";
import { Keys } from "@/components/keys";
import { Panel } from "@/components/panel";

const SECTIONS = [
  [
    "/loot",
    "Loot appraisal",
    "See every modifier, tier and roll range of the item you just checked.",
  ],
  [
    "/tree",
    "Passive tree",
    "Plan passive nodes on the game's own tree and watch your numbers change.",
  ],
] as const;

export default function Home() {
  return (
    <div className="relative">
      <Watcher className="absolute -top-10 right-0 -z-10 h-96 opacity-60 max-sm:opacity-20" />
      <h1 className="text-4xl font-semibold sm:text-5xl">
        Hover an item.
        <br />
        Press <Keys combo="F8" />
      </h1>
      <p className="mt-5 max-w-md text-lg text-muted">
        The desktop helper copies the item you are pointing at, and it appears in your browser
        without taking you out of the game.
      </p>
      <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/loot" className="btn">
          Open the loot appraisal
        </Link>
        <Link href="/settings" className="btn btn-quiet">
          Set up the helper
        </Link>
      </p>

      <MyCharacter />

      <Panel className="mt-12">
        <ul className="divide-y divide-line">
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
      </Panel>
      <p className="mt-4 text-sm text-muted">
        Loading your character from your account is not possible yet: Grinding Gear Games is not
        accepting new app registrations.
      </p>
    </div>
  );
}
