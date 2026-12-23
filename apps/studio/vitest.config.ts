import { defineConfig } from "vitest/config";

// Separate from vite.config.ts: the React Router plugin only works inside its own dev server and build.
export default defineConfig({ test: { environment: "jsdom", setupFiles: "./app/test-setup.ts" } });
