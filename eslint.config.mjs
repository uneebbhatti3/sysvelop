import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Third-party agent skills and QA output are not project code.
    ".agents/**",
    ".claude/**",
    "qa/**",
    "test-results/**",
    "playwright-report/**",
    "Career Portal/**",
  ]),
]);

export default eslintConfig;
