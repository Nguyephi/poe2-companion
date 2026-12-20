/** Vite/Vitest `?raw` imports, used by tests to load fixture files. */
declare module "*?raw" {
  const content: string;
  export default content;
}
