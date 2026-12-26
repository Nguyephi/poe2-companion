import { useSyncExternalStore } from "react";

/** The classes GGG's tree export has a portrait of: `public/tree-art/background-<class>.webp`. */
export const PORTRAIT_CLASSES = [
  "Druid",
  "Duelist",
  "Huntress",
  "Mercenary",
  "Monk",
  "Ranger",
  "Shadow",
  "Sorceress",
  "Warrior",
  "Witch",
] as const;

/** A class's portrait: 0 is its own, those after it are its ascendancies in the game's order. */
export interface Backdrop {
  className: string;
  picture: number;
}

/** What Settings can say: go along with the Build Planner, show nothing, or always one class. */
export const FOLLOW = "follow";
export const OFF = "off";

const ACTIVE_KEY = "poe2-backdrop-active";
const CHOICE_KEY = "poe2-backdrop-choice";

const listeners = new Set<() => void>();
/** For a browser that does not let us save: it lasts until a reload. */
const unsaved = new Map<string, string>();

function read(key: string): string | null {
  try {
    // First what could not be saved: it is newer than what is stored.
    return unsaved.get(key) ?? localStorage.getItem(key);
  } catch {
    return unsaved.get(key) ?? null;
  }
}

function write(key: string, value: string): void {
  if (read(key) === value) return;
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another window's Build Planner counts too.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

const hasPortrait = (className: string | undefined): className is string =>
  (PORTRAIT_CLASSES as readonly (string | undefined)[]).includes(className);

/** The Build Planner's open tab changed: other pages show this class now. */
export const showClass = ({ className, picture }: Backdrop) =>
  write(ACTIVE_KEY, `${className}:${picture}`);

export const chooseBackdrop = (choice: string) => write(CHOICE_KEY, choice);

export function useBackdropChoice(): string {
  const choice = useSyncExternalStore(
    subscribe,
    () => read(CHOICE_KEY),
    () => null,
  );
  return choice === OFF || hasPortrait(choice ?? undefined) ? (choice as string) : FOLLOW;
}

/** The portrait to show; before the Build Planner was ever opened, that of `fallback`. */
export function useBackdrop(fallback: string | null): Backdrop | null {
  const choice = useBackdropChoice();
  const active = useSyncExternalStore(
    subscribe,
    () => read(ACTIVE_KEY),
    () => null,
  );
  if (choice === OFF) return null;
  if (choice !== FOLLOW) return { className: choice, picture: 0 };
  const [className, at] = active?.split(":") ?? [];
  if (hasPortrait(className)) {
    const picture = Number(at);
    return { className, picture: Number.isInteger(picture) && picture >= 0 ? picture : 0 };
  }
  return hasPortrait(fallback ?? undefined) ? { className: fallback!, picture: 0 } : null;
}

/** Where a portrait is on its class's sheet, in CSS. The sheets are two rows of equal squares. */
export function portraitStyle({ className, picture }: Backdrop) {
  const columns = className === "Witch" ? 3 : 2;
  const at = picture < columns * 2 ? picture : 0;
  const x = ((at % columns) / (columns - 1)) * 100;
  const y = Math.floor(at / columns) * 100;
  return {
    backgroundImage: `url("/tree-art/background-${className.toLowerCase()}.webp")`,
    backgroundSize: `${columns * 100}% 200%`,
    backgroundPosition: `${x}% ${y}%`,
  };
}
