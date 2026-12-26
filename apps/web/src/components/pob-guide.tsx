import Link from "next/link";
import { Panel } from "./panel";

const RELEASES = "https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases";
const label = "font-semibold text-gold";

/** How to get and use PoB2, for someone who has never seen it. Button names are PoB2's own. */
export function PobGuide() {
  return (
    <section aria-labelledby="pob2" className="mt-12 scroll-mt-4">
      <Panel>
        <h2 id="pob2" className="text-xl font-semibold text-gold">
          Get your character from PoB2
        </h2>
        <p className="mt-2 text-muted">
          Path of Building 2 (PoB2) is an open-source build planner made by the community. It reads
          your character from your Path of Exile account, and this site reads it from PoB2. You need
          it only for your own character: the Build Planner and loot appraisal work without it.
        </p>
        <ol className="mt-5 list-decimal space-y-4 pl-6 marker:font-semibold marker:text-gold">
          <li>
            <strong>Download it.</strong> Open{" "}
            <a href={RELEASES} target="_blank" rel="noreferrer" className="text-gold underline">
              PoB2&apos;s official download page
            </a>{" "}
            and, under the newest release, pick the installer, or the portable zip to run it without
            installing.
          </li>
          <li>
            <strong>Sign in.</strong> In PoB2, start a new build and open{" "}
            <span className={label}>Import/Export Build</span>. Press{" "}
            <span className={label}>Authorize with Path of Exile</span> and sign in on the page that
            opens in your browser.
          </li>
          <li>
            <strong>Import your character.</strong> Choose your realm and press{" "}
            <span className={label}>Start</span>, then choose your league and character. Press{" "}
            <span className={label}>Passive Tree and Jewels</span>, then{" "}
            <span className={label}>Items and Skills</span>.
          </li>
          <li>
            <strong>Bring it here,</strong> one of two ways:
            <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-muted">
              <li>
                By hand: under Build Sharing press <span className={label}>Generate</span>, then{" "}
                <span className={label}>Copy</span>, and paste the code into{" "}
                <a href="#my-character" className="text-gold underline">
                  My character
                </a>
                .
              </li>
              <li>
                By itself: with the{" "}
                <Link href="/settings" className="text-gold underline">
                  desktop helper
                </Link>{" "}
                running and this site open, save the build in PoB2.
              </li>
            </ul>
          </li>
          <li>
            <strong>Changed your gear?</strong> Import again in PoB2 (step 3), then bring it here
            again (step 4). PoB2 does not notice new gear by itself.
          </li>
        </ol>
        <p className="mt-5 text-sm text-muted">
          You sign in to PoB2, never to this site, and we do not see your account or password. PoB2
          is a separate program: it is not made by us or by Grinding Gear Games.
        </p>
      </Panel>
    </section>
  );
}
