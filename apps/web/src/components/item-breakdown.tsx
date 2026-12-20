import type { Mod, ModLine, ParsedItem } from "@poe2/items";
import { statKey, type Annotation, type Mark } from "@/lib/compare";
import { itemName } from "@/lib/item-name";
import { rarityClass } from "@/lib/rarity";
import { Corners } from "./corners";

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const rollText = (line: ModLine) => line.rolls.map((r) => `${r.min}–${r.max}`).join(", ");

const TONE = { better: "text-better", worse: "text-worse", neutral: "text-muted" } as const;
const WORD = { better: "better", worse: "worse" } as const;
const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

// A glyph as well as the colour, so colour is never the only signal.
const GLYPH = { better: "▲", worse: "▼", neutral: "◆" } as const;
const SAYS = { better: "better", worse: "worse", neutral: "different" } as const;

/** What swapping to the other item does to this line, in words, a glyph and the numbers. */
function Gap({ mark }: { mark: Mark }) {
  const several = mark.deltas.length > 1;
  const gap = (several ? mark.deltas : mark.deltas.filter(Boolean)).map(signed).join(", ");
  return (
    <>
      <span aria-hidden className="ml-2 text-sm">
        {GLYPH[mark.tone]}
        {gap && ` ${gap}`}
      </span>
      <span className="sr-only">{`${SAYS[mark.tone]}${gap ? ` ${gap}` : ""}`}</span>
    </>
  );
}

/** Finds the mark for a line by its stat; the gap goes on the first line of a stat only. */
type MarkAt = (
  section: string,
  index: number,
  text: string,
) => { mark: Mark; gap: boolean } | undefined;

function markLookup(against: Annotation | undefined, sections: [string, string[]][]): MarkAt {
  const first = new Map<string, string>();
  for (const [section, lines] of sections) {
    lines.forEach((text, index) => {
      const key = statKey(text);
      if (!first.has(key)) first.set(key, `${section}:${index}`);
    });
  }
  return (section, index, text) => {
    const key = statKey(text);
    const mark = against?.marks.get(key);
    return mark ? { mark, gap: first.get(key) === `${section}:${index}` } : undefined;
  };
}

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

function ModList({ title, mods, markAt }: { title: string; mods: Mod[]; markAt: MarkAt }) {
  if (mods.length === 0) return null;
  const lines = mods.flatMap((mod) => mod.lines.map((line) => ({ mod, line })));
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-1">
        {lines.map(({ mod, line }, index) => {
          const found = markAt(title, index, line.text);
          return (
            <li key={index}>
              <div className={found ? TONE[found.mark.tone] : "text-rarity-magic"}>
                {line.text}
                {found?.gap && <Gap mark={found.mark} />}
              </div>
              <div className="text-xs leading-tight text-muted">{modDetails(mod, line)}</div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function TextList({
  title,
  lines,
  className,
  markAt,
}: {
  title: string;
  lines: string[];
  className: string;
  markAt?: MarkAt;
}) {
  if (lines.length === 0) return null;
  return (
    <Section title={title}>
      <ul className={className}>
        {lines.map((line, index) => {
          const found = markAt?.(title, index, line);
          return (
            <li key={index} className={found ? TONE[found.mark.tone] : undefined}>
              {line}
              {found?.gap && <Gap mark={found.mark} />}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** The captured item, laid out like the game's tooltip. */
export function ItemBreakdown({ item, against }: { item: ParsedItem; against?: Annotation }) {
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

  const markFor = (name: string) => against?.marks.get(name);
  const modTexts = (mods: Mod[]) => mods.flatMap((mod) => mod.lines.map((line) => line.text));
  const markAt = markLookup(against, [
    ["Runes", item.runes.map((r) => r.text)],
    ["Enchantments", item.enchants.map((e) => e.text)],
    ["Implicit modifiers", modTexts(item.implicits)],
    ["Explicit modifiers", modTexts(item.explicits)],
  ]);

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
                  <dd
                    className={`inline ${markFor(name) ? TONE[markFor(name)!.tone] : "text-foreground"}`}
                  >
                    {value}
                  </dd>
                  {markFor(name) && <Gap mark={markFor(name)!} />}
                </div>
              ))}
            </dl>
          </div>
        )}
        {requirements && <p className="text-muted">{`Requires: ${requirements}`}</p>}
        {item.itemLevel !== null && <p className="text-muted">{`Item Level: ${item.itemLevel}`}</p>}
        {item.sockets.length > 0 && <p className="text-muted">Sockets: {item.sockets.join(" ")}</p>}
        <TextList
          markAt={markAt}
          title="Runes"
          lines={item.runes.map((r) => r.text)}
          className="text-rarity-magic"
        />
        <TextList
          markAt={markAt}
          title="Enchantments"
          lines={item.enchants.map((e) => e.text)}
          className="text-rarity-magic"
        />
        <ModList title="Implicit modifiers" mods={item.implicits} markAt={markAt} />
        <ModList title="Explicit modifiers" mods={item.explicits} markAt={markAt} />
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
