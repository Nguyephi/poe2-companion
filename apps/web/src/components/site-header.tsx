"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LastCapture } from "./last-capture";

const LINKS = [
  ["/", "Home"],
  ["/character", "Equipped gear"],
  ["/loot", "Loot appraisal"],
  ["/builds", "Builds"],
  ["/tree", "Passive tree"],
  ["/settings", "Settings"],
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  // The tree needs the room: one line, as wide as the page.
  const slim = pathname === "/tree";
  return (
    <header className="border-b border-line bg-linear-to-b from-surface to-background shadow-[0_1px_0_rgb(203_167_94/0.25),0_8px_24px_rgb(0_0_0/0.5)]">
      <div
        className={
          slim
            ? "flex w-full flex-wrap items-baseline gap-x-6 px-4 py-1"
            : "mx-auto flex w-full max-w-3xl flex-col gap-1 px-4 py-3"
        }
      >
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4">
          <p className="font-display text-lg font-semibold text-gold">POE2 Companion</p>
          <LastCapture />
        </div>
        <nav aria-label="Main">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {LINKS.map(([href, label]) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={pathname === href ? "page" : undefined}
                  className="nav-link"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
