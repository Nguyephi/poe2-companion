"use client";

import type { ParsedItem } from "@poe2/items";
import { isSameItem, slotsFor, statDifference, type Change } from "@/lib/compare";
import { itemName } from "@/lib/item-name";
import { useCharacter } from "./character-provider";
import { ItemBreakdown } from "./item-breakdown";

function Marker({ up }: { up: boolean }) {
  return (
    <>
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      <span className="sr-only">{up ? "up" : "down"}</span>
    </>
  );
}

const signed = (value: number) => (value > 0 ? `+${value}` : `${value}`);

function Changed({ change }: { change: Change }) {
  return (
    <li>
      {change.text}{" "}
      {change.was && <span className="text-sm text-muted">{`(was ${change.was})`}</span>}
      {change.deltas.filter(Boolean).map((delta, index) => (
        <span key={index} className="ml-2 whitespace-nowrap text-muted">
          <Marker up={delta > 0} /> {signed(delta)}
        </span>
      ))}
    </li>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <div>
      <p className="text-sm text-muted">{title}</p>
      <ul>{children}</ul>
    </div>
  );
}

function Differences({ incoming, equipped }: { incoming: ParsedItem; equipped: ParsedItem }) {
  const { gained, lost, changed } = statDifference(incoming, equipped);
  if (!incoming.unidentified && gained.length + lost.length + changed.length === 0) {
    return <p>The modifiers and shared defences read the same.</p>;
  }
  const line = (text: string, up: boolean) => (
    <li key={text}>
      <Marker up={up} /> <span>{text}</span>
    </li>
  );
  return (
    <div className="flex flex-col gap-2">
      {incoming.unidentified && <p>Unidentified: its modifiers are not known yet.</p>}
      <Group title="Changed">
        {changed.map((change) => (
          <Changed key={change.text} change={change} />
        ))}
      </Group>
      <Group title="Gained">{gained.map((text) => line(text, true))}</Group>
      <Group title="Lost">{lost.map((text) => line(text, false))}</Group>
    </div>
  );
}

/**
 * The captured item, beside what the character has in the same slot when that is known. Without a
 * character, or for an item class with no slot, it is just the item.
 */
export function Appraisal({ item }: { item: ParsedItem }) {
  const { character } = useCharacter();
  const slots = slotsFor(item.itemClass);
  if (!character || slots.length === 0) return <ItemBreakdown item={item} />;

  const worn = slots.map((slot) => ({
    slot,
    item: character.build.equipped.find((entry) => entry.slot === slot)?.item,
  }));
  if (worn.some((entry) => entry.item && isSameItem(item, entry.item))) {
    return (
      <div className="flex flex-col items-center gap-2">
        <p className="border border-line bg-surface px-3 py-1 font-semibold text-gold">Equipped</p>
        <ItemBreakdown item={item} />
      </div>
    );
  }

  const filled = worn.flatMap(({ slot, item: other }) => (other ? [{ slot, item: other }] : []));
  const empty = worn.filter((entry) => !entry.item).map((entry) => entry.slot);
  // Only a two-handed weapon compares with Weapon 1 alone.
  const offHand =
    slots.join() === "Weapon 1"
      ? character.build.equipped.find((entry) => entry.slot === "Weapon 2")?.item
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`grid items-start gap-3 ${filled.length > 1 ? "md:grid-cols-3" : "sm:grid-cols-2"}`}
      >
        <div>
          <p className="mb-1 text-center text-sm text-muted">New item</p>
          <ItemBreakdown item={item} />
        </div>
        {filled.map((entry) => (
          <div key={entry.slot}>
            <p className="mb-1 text-center text-sm text-muted">{`Equipped: ${entry.slot}`}</p>
            <ItemBreakdown item={entry.item} />
          </div>
        ))}
      </div>

      <section aria-labelledby="comparison" className="frame p-5">
        <h3 id="comparison" className="mb-2 text-lg font-semibold text-gold">
          Comparison (estimate)
        </h3>
        {empty.length > 0 && <p className="mb-2">{`Nothing equipped in ${empty.join(", ")}.`}</p>}
        {offHand && (
          <p className="mb-2">
            {`A two-handed weapon would also replace ${itemName(offHand)} (Weapon 2), which is not counted here.`}
          </p>
        )}
        <div className="flex flex-col gap-4">
          {filled.map((entry) => {
            const title = `Compared with ${itemName(entry.item)} (${entry.slot})`;
            return (
              <div key={entry.slot} role="group" aria-label={title}>
                <p className="mb-1 font-semibold">{title}</p>
                <Differences incoming={item} equipped={entry.item} />
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-sm text-muted">
          This compares modifier lines (adding together lines worded the same), and armour, evasion
          and energy shield, quality included, when both items have them. It does not cover weapon
          damage, attack speed or other base stats, requirements, sockets, or what a change does to
          your character, so there is no verdict. It cannot tell what kind of item is in a weapon
          slot, so a weapon may be shown against a shield or focus.
        </p>
      </section>
    </div>
  );
}
