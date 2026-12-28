import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig({
  files: ["frontend/**/*.{js,mjs,jsx,ts,tsx}"],
  ignores: ["frontend/dist/**", "frontend/coverage/**"],
  extends: [
    js.configs.recommended,
    tseslint.configs.recommended,
    reactHooks.configs.flat.recommended,
    jsxA11y.flatConfigs.recommended,
  ],
  languageOptions: { globals: globals.browser },
  rules: { complexity: ["error", 15] },
});
