"use client";

import { useEffect, useState } from "react";

/**
 * GGG's own pictures for the tree, from its official passive tree export (see
 * `packages/data/scripts/update-tree.mjs`). They only live in `public/tree-art`: without that folder
 * the map draws its own shapes.
 */

/** `[x, y, width, height]` on a sheet. */
export type Rect = readonly [number, number, number, number];

export interface TreeArt {
  /** Where each picture is, by sheet and name. */
  sprites: Readonly<Record<string, Readonly<Record<string, Rect>>>>;
  sheets: Readonly<Record<string, CanvasImageSource>>;
}

const FOLDER = "/tree-art/";
/** The sheets are drawn at half the tree's own scale. */
export const ART_SCALE = 2;
const SHEETS = ["frame", "group-background", "mastery-effect-active", "skills", "skills-disabled"];

async function image(sheet: string): Promise<HTMLImageElement> {
  const element = new Image();
  element.src = `${FOLDER}${sheet}.webp`;
  await element.decode();
  return element;
}

let common: Promise<TreeArt> | null = null;
function loadCommon(): Promise<TreeArt> {
  common ??= (async () => {
    const response = await fetch(`${FOLDER}sprites.json`);
    if (!response.ok) throw new Error(`sprites.json answered ${response.status}`);
    const sprites = (await response.json()) as TreeArt["sprites"];
    const images = await Promise.all(SHEETS.map(image));
    return { sprites, sheets: Object.fromEntries(SHEETS.map((name, at) => [name, images[at]!])) };
  })();
  // A failure is not kept: the next visit to the page tries again.
  common.catch(() => (common = null));
  return common;
}

export const portraitSheet = (className: string) => `background-${className.toLowerCase()}`;

/** The pictures, with the portraits of one class; null until they are there, or if they are not. */
export function useTreeArt(className: string | null): TreeArt | null {
  const [art, setArt] = useState<TreeArt | null>(null);
  useEffect(() => {
    let current = true;
    void (async () => {
      const loaded = await loadCommon();
      if (current) setArt((was) => was ?? loaded);
      const sheet = className && portraitSheet(className);
      if (!sheet || !loaded.sprites[sheet]) return;
      const portrait = await image(sheet);
      if (current) {
        setArt((was) => ({ ...loaded, sheets: { ...(was ?? loaded).sheets, [sheet]: portrait } }));
      }
    })().catch(() => undefined);
    return () => {
      current = false;
    };
  }, [className]);
  return art;
}
