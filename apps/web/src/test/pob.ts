import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync, inflateSync } from "node:zlib";

/** A real level 25 Shadow with 13 equipped items. */
export const SAMPLE_CODE = readFileSync(
  resolve(__dirname, "../../../../packages/items/fixtures/pob2-code-shadow-assassin-lvl25.txt"),
  "utf8",
);

export const encodePob = (xml: string) => deflateSync(xml).toString("base64url");

export const SAMPLE_XML = inflateSync(Buffer.from(SAMPLE_CODE.trim(), "base64url")).toString();

/** As if the sample had been imported on an earlier visit. */
export const storeSampleCharacter = () =>
  localStorage.setItem(
    "poe2-character",
    JSON.stringify({ xml: SAMPLE_XML, importedAt: "2026-12-20T12:00:00Z" }),
  );

export const fixture = (name: string) =>
  readFileSync(resolve(__dirname, `../../../../packages/items/fixtures/${name}.txt`), "utf8");
