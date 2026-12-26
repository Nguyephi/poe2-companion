/** Which picture an item gets in its slot: `public/art/<kind>.webp`. */
export const GEAR_KINDS = [
  "helmet",
  "body",
  "gloves",
  "boots",
  "belt",
  "ring",
  "amulet",
  "life-flask",
  "mana-flask",
  "charm",
  "blade",
  "bow",
  "crossbow",
  "quiver",
  "shield",
  "focus",
  "staff",
  "wand",
  "mace",
  "axe",
  "spear",
  "other",
] as const;
export type GearKind = (typeof GEAR_KINDS)[number];

const BY_SLOT: [RegExp, GearKind][] = [
  [/^Helmet/, "helmet"],
  [/^Body Armour/, "body"],
  [/^Gloves/, "gloves"],
  [/^Boots/, "boots"],
  [/^Belt/, "belt"],
  [/^Ring/, "ring"],
  [/^Amulet/, "amulet"],
  [/^Charm/, "charm"],
];

/** Read in order: "Crossbows" before "Bows", "Quarterstaves" with the staves. */
const BY_WORD: [RegExp, GearKind][] = [
  [/crossbow/i, "crossbow"],
  [/quiver/i, "quiver"],
  [/bow/i, "bow"],
  [/shield|buckler|targe/i, "shield"],
  [/foci|focus/i, "focus"],
  [/wand/i, "wand"],
  [/sta(ff|ves)/i, "staff"],
  [/mace|sceptre|hammer|maul|flail|club/i, "mace"],
  [/axe|hatchet/i, "axe"],
  [/spear/i, "spear"],
  // Carved and worn like a charm, so it shares that drawing.
  [/talisman/i, "charm"],
];

/** From the slot, and for weapons and flasks from the item's class and base type. */
export function gearKind(
  slot: string,
  item?: { itemClass: string | null; baseType: string | null },
): GearKind {
  const worn = BY_SLOT.find(([pattern]) => pattern.test(slot));
  if (worn) return worn[1];
  const text = `${item?.itemClass ?? ""} ${item?.baseType ?? ""}`;
  if (/^Flask/.test(slot)) {
    if (/mana/i.test(text)) return "mana-flask";
    if (/life/i.test(text)) return "life-flask";
    return slot === "Flask 2" ? "mana-flask" : "life-flask";
  }
  if (/^Weapon/.test(slot)) return BY_WORD.find(([pattern]) => pattern.test(text))?.[1] ?? "blade";
  return "other";
}
