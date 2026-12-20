import type { ParsedItem } from "@poe2/items";

export const itemName = (item: ParsedItem) => item.name ?? item.baseType ?? "Unnamed item";
