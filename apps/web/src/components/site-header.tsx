"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LastCapture } from "./last-capture";

const LINKS = [
  ["/", "Home"],
  ["/loot", "Loot identifier"],
  ["/builds", "Builds"],
  ["/tree", "Passive tree"],
  ["/helper", "Helper"],
  ["/settings", "Settings"],
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-4 py-3">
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
                  className="inline-block border-b-2 border-transparent py-1 text-muted transition-colors hover:text-foreground aria-[current=page]:border-gold aria-[current=page]:text-foreground"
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
