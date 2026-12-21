/** Vite/Vitest `?raw` imports, used by tests to load the item fixtures of @poe2/items. */
declare module "*?raw" {
  const content: string;
  export default content;
}
