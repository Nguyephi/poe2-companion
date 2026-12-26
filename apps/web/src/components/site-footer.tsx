import { Arcade } from "./ornaments";

export function SiteFooter() {
  return (
    <footer className="text-center text-sm text-muted">
      <Arcade />
      <p className="px-4 py-6">
        POE2 Companion is a fan project and is not affiliated with or endorsed by Grinding Gear
        Games. Path of Exile is a trademark of Grinding Gear Games.
      </p>
    </footer>
  );
}
