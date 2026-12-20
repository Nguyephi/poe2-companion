import type { Mod, ModLine, ParsedItem } from "@poe2/items";
import { rarityClass } from "@/lib/rarity";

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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h3 className="mb-1 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function ModList({ title, mods }: { title: string; mods: Mod[] }) {
  if (mods.length === 0) return null;
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-2">
        {mods.flatMap((mod, modIndex) =>
          mod.lines.map((line, lineIndex) => (
            <li key={`${modIndex}-${lineIndex}`}>
              <div>{line.text}</div>
              <div className="text-sm text-muted">{modDetails(mod, line)}</div>
            </li>
          )),
        )}
      </ul>
    </Section>
  );
}

function TextList({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <Section title={title}>
      <ul>
        {lines.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    </Section>
  );
}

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

  const facts: [string, string | number | null][] = [
    ["Item class", item.itemClass],
    ["Rarity", item.rarity],
    ["Base type", item.baseType],
    ["Item level", item.itemLevel],
    ["Quality", item.quality === null ? null : `${item.quality}%`],
    ["Requires", requirements || null],
    ["Sockets", item.sockets.join(" ") || null],
    ...item.properties
      .filter((p) => p.name !== "Quality")
      .map((p): [string, string] => [p.name, p.value]),
  ];

  const states = [
    item.corrupted && "Corrupted",
    item.fractured && "Fractured",
    item.mirrored && "Mirrored",
    item.unidentified && "Unidentified",
  ].filter(Boolean);

  return (
    <div className="flex motion-safe:animate-arrive flex-col gap-4 rounded border border-line bg-surface p-4">
      <h2
        className={`border-b border-line pb-3 text-center text-2xl font-semibold ${rarityClass(item.rarity)}`}
      >
        {item.name ?? item.baseType ?? "Unnamed item"}
      </h2>
      {states.length > 0 && <p className="font-medium text-danger">{states.join(", ")}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4">
        {facts
          .filter(([, value]) => value !== null)
          .map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted">{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <TextList title="Runes" lines={item.runes.map((r) => r.text)} />
      <TextList title="Enchantments" lines={item.enchants.map((e) => e.text)} />
      <ModList title="Implicit modifiers" mods={item.implicits} />
      <ModList title="Explicit modifiers" mods={item.explicits} />
      <TextList title="Unparsed lines" lines={item.unparsed} />
    </div>
  );
}
