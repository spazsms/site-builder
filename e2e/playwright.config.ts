import { defineConfig } from "@playwright/test";
import { WEBGL_ARGS } from "./site.ts";

const port = 3100;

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
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    {
      name: "phone",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: "node serve.ts",
    env: { PORT: String(port) },
    port,
    reuseExistingServer: !process.env.CI,
  },
});
