// ESLint config for packages/* and apps/helper. apps/web has its own Next.js config.
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["**/dist/**", "**/out/**", "**/coverage/**", "packages/data/raw/**"]),
  {
    files: ["packages/**/*.ts", "apps/helper/**/*.ts", "src/**/*.ts", "electron.vite.config.ts"],
    extends: [tseslint.configs.strict, tseslint.configs.stylistic],
  },
  {
    // The engine is pure: callers pass in data and classifiers. Only its tests read real data.
    files: ["packages/engine/src/**/*.ts"],
    ignores: ["packages/engine/src/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@poe2/data", "@poe2/data/*", "@poe2/items", "@poe2/items/*"],
              message: "The engine must not depend on @poe2/data or @poe2/items (tests may).",
            },
            {
              regex: "\\?raw$",
              message: "The engine must not import files with ?raw (tests may).",
            },
          ],
        },
      ],
    },
  },
  prettier,
]);
