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
  prettier,
]);
