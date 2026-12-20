import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <ComingSoon
      title="Settings"
      summary="Settings for this website. The helper's hotkey and port are changed from its tray icon."
      plans={[
        "Connect your account, once sign-in is available.",
        "Choose your league.",
        "Show which game data version the numbers come from.",
      ]}
    />
  );
}
