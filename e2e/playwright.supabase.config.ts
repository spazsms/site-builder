import { defineConfig } from "@playwright/test";
import { WEBGL_ARGS } from "./site.ts";
import { localSupabase } from "./supabase.ts";

// The studio on the local Supabase stack (`npm run e2e:supabase`): sign-in and sessions. Needs the
// built site as the preview, as in playwright.config.ts, and `npm run start -w backends/supabase`.
const port = 3100;
const studioPort = 3001;
const supabase = localSupabase();

export default defineConfig({
  testDir: ".",
  testMatch: "studio-supabase.spec.ts",
  outputDir: "results",
  timeout: 60_000,
  // The first page of a cold dev server takes longer than the default 5 seconds.
  expect: { timeout: 15_000 },
  // One seed, one database: the tests run one at a time.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${studioPort}`,
    viewport: { width: 1440, height: 900 },
    actionTimeout: 15_000,
    launchOptions: { args: WEBGL_ARGS },
  },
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
        VITE_DATA_ADAPTER: "supabase",
        VITE_SUPABASE_URL: supabase.url,
        VITE_SUPABASE_KEY: supabase.key,
      },
      url: `http://localhost:${studioPort}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
