import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

/** A real level 25 Shadow with 13 equipped items. */
export const SAMPLE_CODE = readFileSync(
  resolve(__dirname, "../../../../packages/items/fixtures/pob2-code-shadow-assassin-lvl25.txt"),
  "utf8",
);

export const encodePob = (xml: string) => deflateSync(xml).toString("base64url");
