import Link from "next/link";
import { PobGuide } from "@/components/pob-guide";
import { Statue } from "@/components/ornaments";
import { MyCharacter } from "@/components/my-character";
import { Keys } from "@/components/keys";
import { Panel } from "@/components/panel";

const SECTIONS = [
  [
    "/tree",
    "Build Planner",
    "Plan any class on the game's own passive tree and watch your numbers change.",
  ],
  [
    "/loot",
    "Loot appraisal",
    "See every modifier, tier and roll range of the item you just checked.",
  ],
  ["/character", "Equipped gear", "What your character wears, with every stat on each piece."],
] as const;

export default function Home() {
  return (
    <div className="relative">
      <Statue
        figure="angel"
        className="absolute -top-8 right-[clamp(-14rem,calc((50rem-100vw)/2),0rem)] -z-10 h-[28rem] w-auto opacity-80 max-xl:opacity-25"
      />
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
      <PobGuide />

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
