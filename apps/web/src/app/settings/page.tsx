import type { Metadata } from "next";
import { PageHeading } from "@/components/page-heading";
import { Panel } from "@/components/panel";
import { BackgroundSetting } from "./background-setting";
import { DesktopHelper } from "./desktop-helper";

export const metadata: Metadata = { title: "Settings" };

const PLANS = ["Choose your league.", "Show which game data version the numbers come from."];

export default function SettingsPage() {
  return (
    <>
      <PageHeading title="Settings">
        The desktop helper, the background and your account.
      </PageHeading>
      <div className="flex flex-col gap-6">
        <DesktopHelper />
        <BackgroundSetting />

        <section aria-labelledby="account">
          <Panel>
            <h2 id="account" className="mb-2 text-xl font-semibold text-gold">
              Account
            </h2>
            <p className="max-w-prose">
              Sign-in with a GGG account is coming once GGG reopens app registration.
            </p>
            <p className="max-w-prose">This site will never ask for your GGG password.</p>
          </Panel>
        </section>

        <Panel>
          <p className="mb-3 font-semibold">Coming soon. Settings will also:</p>
          <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 marker:text-gold">
            {PLANS.map((plan) => (
              <li key={plan}>{plan}</li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
