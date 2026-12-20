import type { Mod, ModLine, ParsedItem } from "@poe2/items";
import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import { Corners } from "./corners";

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const rollText = (line: ModLine) => line.rolls.map((r) => `${r.min}–${r.max}`).join(", ");

function modDetails(mod: Mod, line: ModLine): string {
  return [
    ...mod.flags.map(capitalise),
    mod.type && capitalise(mod.type),
    mod.name,
    mod.tier !== null && `Tier ${mod.tier}`,
    line.rolls.length > 0 && `rolls ${rollText(line)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** One part of the tooltip. Its title is for screen readers only: the game shows none. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="sr-only">{title}</h3>
      {children}
    </section>
  );
}

function ModList({ title, mods }: { title: string; mods: Mod[] }) {
  if (mods.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-1">
        {mods.flatMap((mod, modIndex) =>
          mod.lines.map((line, lineIndex) => (
            <li key={`${modIndex}-${lineIndex}`}>
              <div className="text-rarity-magic">{line.text}</div>
              <div className="text-xs leading-tight text-muted">{modDetails(mod, line)}</div>
            </li>
          )),
        )}
      </ul>
    </Section>
  );
}

function TextList({
  title,
  lines,
  className,
}: {
  title: string;
  lines: string[];
  className: string;
}) {
  if (lines.length === 0) return null;
  return (
    <Section title={title}>
      <ul className={className}>
        {lines.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    </Section>
  );
}

/** The captured item, laid out like the game's tooltip. */
export function ItemBreakdown({ item }: { item: ParsedItem }) {
  if (!item.itemClass && !item.rarity) {
    return <p role="alert">This does not look like an item copied from the game.</p>;
  }

  const { level, str, dex, int } = item.requirements ?? {};
  const requirements = [
    level && `Level ${level}`,
    str && `${str} Str`,
    dex && `${dex} Dex`,
    int && `${int} Int`,
  ]
    .filter(Boolean)
    .join(", ");

  const properties: [string, string][] = [
    ...(item.quality === null ? [] : [["Quality", `${item.quality}%`] as [string, string]]),
    ...item.properties
      .filter((p) => p.name !== "Quality")
      .map((p): [string, string] => [p.name, p.value]),
  ];

  const states = [
    item.corrupted && "Corrupted",
    item.fractured && "Fractured",
    item.mirrored && "Mirrored",
    item.unidentified && "Unidentified",
  ].filter((state) => state !== false);

  // Magic and normal copies carry their base type inside the name.
  const hasOwnName = item.rarity === "Rare" || item.rarity === "Unique";

  return (
    <article className="frame mx-auto w-full max-w-md text-center motion-safe:animate-arrive">
      <header className="tooltip-banner" data-rarity={item.rarity}>
        <h2 className={`text-2xl font-semibold ${rarityClass(item.rarity)}`}>{itemName(item)}</h2>
        {hasOwnName && item.name && item.baseType && (
          <p className="font-display text-foreground">{item.baseType}</p>
        )}
        {item.rarity && <p className="sr-only">{item.rarity} item</p>}
      </header>

      <div className="tooltip-body px-5 pt-3 pb-5">
        {(item.itemClass || properties.length > 0) && (
          <div>
            {item.itemClass && <p className="text-muted">{item.itemClass}</p>}
            <dl>
              {properties.map(([name, value]) => (
                <div key={name}>
                  <dt className="inline text-muted">{name}:</dt>{" "}
                  <dd className="inline text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {requirements && <p className="text-muted">{`Requires: ${requirements}`}</p>}
        {item.itemLevel !== null && <p className="text-muted">{`Item Level: ${item.itemLevel}`}</p>}
        {item.sockets.length > 0 && <p className="text-muted">Sockets: {item.sockets.join(" ")}</p>}
        <TextList
          title="Runes"
          lines={item.runes.map((r) => r.text)}
          className="text-rarity-magic"
        />
        <TextList
          title="Enchantments"
          lines={item.enchants.map((e) => e.text)}
          className="text-rarity-magic"
        />
        <ModList title="Implicit modifiers" mods={item.implicits} />
        <ModList title="Explicit modifiers" mods={item.explicits} />
        <TextList title="Unparsed lines" lines={item.unparsed} className="text-sm text-muted" />
        {states.length > 0 && (
          <div>
            {states.map((state) => (
              <p
                key={state}
                className={`font-semibold ${state === "Corrupted" ? "text-danger" : "text-muted"}`}
              >
                {state}
              </p>
            ))}
          </div>
        )}
      </div>
      <Corners />
    </article>
  );
}
