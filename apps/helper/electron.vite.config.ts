import { resolve } from "node:path";
import { defineConfig } from "electron-vite";

// Entry points. Sandboxed preload scripts may only require "electron", so they must not share code.
export default defineConfig({
  main: {},
  preload: {
    build: {
      rollupOptions: {
        input: {
          overlay: resolve(__dirname, "src/preload/overlay.ts"),
          settings: resolve(__dirname, "src/preload/settings.ts"),
        },
      },
    },
  },
  renderer: {
    build: { rollupOptions: { input: resolve(__dirname, "src/renderer/index.html") } },
  },
});
