import type { Metadata } from "next";
import { HelperPanel } from "./helper-panel";

export const metadata: Metadata = { title: "Helper" };

export default function HelperPage() {
  return <HelperPanel />;
}
