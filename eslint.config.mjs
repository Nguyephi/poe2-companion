// ESLint config for packages/*. apps/web has its own Next.js config.
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier/flat";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["**/dist/**", "**/coverage/**", "packages/data/raw/**"]),
  {
    files: ["packages/**/*.ts"],
    extends: [tseslint.configs.strict, tseslint.configs.stylistic],
  },
  prettier,
]);
