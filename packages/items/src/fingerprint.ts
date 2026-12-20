// BigInt() rather than literals: the web app compiles for a target older than ES2020.
const FNV_OFFSET = BigInt("0xcbf29ce484222325");
const FNV_PRIME = BigInt("0x100000001b3");

/**
 * A short id for a copied item's text: 64-bit FNV-1a (not cryptographic) over the UTF-8 bytes,
 * after normalising line endings and trailing whitespace. Written as 16 hex digits.
 *
 * PoE2's item copy has no real item id, so two items whose copies read the same (same base, mods
 * and rolls) share a fingerprint. A Ctrl+C and a Ctrl+Alt+C copy of one item differ.
 */
export function itemFingerprint(text: string): string {
  const normalised = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trimEnd();
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(normalised)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * FNV_PRIME);
  }
  return hash.toString(16).padStart(16, "0");
}
