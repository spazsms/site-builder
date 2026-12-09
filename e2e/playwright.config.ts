import { defineConfig } from "@playwright/test";
import path from "node:path";
import { WEBGL_ARGS } from "./site.ts";

const port = 3100;
// The studio's dev server needs the built site as its preview, and a data folder of its own so the
// tests never touch your draft. The built site only accepts the studio at http://localhost:3001.
const studioPort = 3001;
// A control that is not there is a finding: fail in seconds, not at the test timeout.
const actionTimeout = 15_000;
const studioData = path.resolve(import.meta.dirname, "results/studio-data");

// Tests run against the built site (`npm run build` first; `npm run e2e` does both).
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  outputDir: "results",
  // Software WebGL is slow, so each test gets room to load the model and scroll.
  timeout: 60_000,
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    launchOptions: { args: WEBGL_ARGS },
  },
  projects: [
    {
      name: "desktop",
      testIgnore: ["studio.spec.ts", "gate.spec.ts", "studio-supabase.spec.ts"],
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: "phone",
      testIgnore: ["studio.spec.ts", "gate.spec.ts", "studio-supabase.spec.ts"],
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      // The studio specs share one draft on one server, so they run one project at a time.
      name: "studio",
      testMatch: "studio.spec.ts",
      use: {
        baseURL: `http://localhost:${studioPort}`,
        viewport: { width: 1440, height: 900 },
        actionTimeout,
      },
    },
    {
      name: "studio-phone",
      testMatch: "studio.spec.ts",
      dependencies: ["studio"],
      use: {
        baseURL: `http://localhost:${studioPort}`,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        actionTimeout,
      },
    },
    {
      // The phase 2 exit gate rebuilds the demo through the studio: slow, so it runs last and alone.
      name: "gate",
      testMatch: "gate.spec.ts",
      dependencies: ["studio-phone"],
      use: {
        baseURL: `http://localhost:${studioPort}`,
        viewport: { width: 1440, height: 900 },
        actionTimeout,
      },
    },
  ],
  webServer: [
    {
      command: "node serve.ts",
      env: { PORT: String(port) },
      port,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: "npm run dev -w apps/studio",
      cwd: "..",
      env: {
        VITE_PREVIEW_ORIGIN: `http://127.0.0.1:${port}`,
        STUDIO_DATA_DIR: studioData,
      },
      url: `http://localhost:${studioPort}`,
      // Never reuse one: a studio you started would write the tests' drafts into your data.
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
