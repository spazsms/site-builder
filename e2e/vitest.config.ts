import { defineConfig } from "vitest/config";

// Unit tests for the gate scripts. The Playwright specs (*.spec.ts) run with `npm run e2e`.
export default defineConfig({ root: import.meta.dirname, test: { include: ["*.test.ts"] } });
