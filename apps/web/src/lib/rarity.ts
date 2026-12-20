// Written out in full so that Tailwind sees each class name.
const CLASSES: Record<string, string> = {
  Normal: "text-rarity-normal",
  Magic: "text-rarity-magic",
  Rare: "text-rarity-rare",
  Unique: "text-rarity-unique",
};

/** The colour of an item's name. Other rarities, such as currency, keep the text colour. */
export const rarityClass = (rarity: string | null) => CLASSES[rarity ?? ""] ?? "";
