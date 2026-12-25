/** What a node is mostly about, read from its own text. Only used to colour it. */

export const THEMES = {
  fire: { label: "Fire", colour: "#e8743b" },
  cold: { label: "Cold", colour: "#7cc8f0" },
  lightning: { label: "Lightning", colour: "#e8d24a" },
  chaos: { label: "Chaos and poison", colour: "#b072d6" },
  minion: { label: "Minions", colour: "#4fbfa8" },
  life: { label: "Life", colour: "#d4504a" },
  mana: { label: "Mana and energy shield", colour: "#5b7fe0" },
  dexterity: { label: "Speed, evasion and accuracy", colour: "#62b86a" },
  physical: { label: "Armour and physical", colour: "#b98a62" },
  other: { label: "Other", colour: "#8a8577" },
} as const;

export type Theme = keyof typeof THEMES;

// In order: the first that fits wins, so "Minions deal fire damage" is a minion node.
const RULES: [Theme, RegExp][] = [
  ["minion", /minion|companion|totem/i],
  ["fire", /fire|ignit|burn|flammab/i],
  ["cold", /cold|freez|chill/i],
  ["lightning", /lightning|shock|electrocut/i],
  ["chaos", /chaos|poison|wither/i],
  ["mana", /mana|energy shield|intelligence|spell/i],
  ["life", /\blife\b/i],
  ["dexterity", /evasion|dexterity|accuracy|speed|projectile/i],
  ["physical", /armour|physical|strength|bleed|block|melee/i],
];

export function themeOf(stats: readonly string[]): Theme {
  const text = stats.join(" ");
  return RULES.find(([, words]) => words.test(text))?.[0] ?? "other";
}
