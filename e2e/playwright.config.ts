import { defineConfig, type PlaywrightTestConfig } from "@playwright/test";
import path from "node:path";
import { WEBGL_ARGS } from "./site.ts";
import { localSupabase, ON_SUPABASE, OWNER_STATE } from "./supabase.ts";

const port = 3100;
// The studio's dev server needs the built site as its preview, and a data folder of its own so the
// tests never touch your draft. The built site only accepts the studio at http://localhost:3001.
const studioPort = 3001;
// A control that is not there is a finding: fail in seconds, not at the test timeout.
const actionTimeout = 15_000;
const studioData = path.resolve(import.meta.dirname, "results/studio-data");

// E2E_BACKEND=supabase (`npm run e2e:supabase`): the studio runs on the local Supabase stack, signed
// in as the seed owner, and the sign-in specs run too. Otherwise it runs on json-file data.
const studio = {
  baseURL: `http://localhost:${studioPort}`,
  actionTimeout,
  ...(ON_SUPABASE && { storageState: OWNER_STATE }),
};
const studioEnv = ON_SUPABASE
  ? (() => {
      const { url, key } = localSupabase();
      return { VITE_DATA_ADAPTER: "supabase", VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key };
    })()
  : // Named, so a developer's apps/studio/.env.local (local Supabase) cannot switch the adapter.
    { VITE_DATA_ADAPTER: "json-file", STUDIO_DATA_DIR: studioData };

const supabaseProjects: PlaywrightTestConfig["projects"] = ON_SUPABASE
  ? [
      {
        // Sign-in, sessions and members: each test resets the database, so they come first.
        name: "sessions",
        testMatch: "studio-supabase.spec.ts",
        dependencies: ["warm-up"],
        use: { baseURL: studio.baseURL, actionTimeout, viewport: { width: 1440, height: 900 } },
      },
      {
        name: "supabase-setup",
        testMatch: "supabase.setup.ts",
        dependencies: ["sessions"],
        use: { baseURL: studio.baseURL, actionTimeout },
      },
    ]
  : [];

// The specs that need the studio: the site projects leave them out.
const IGNORED = [
  "studio.spec.ts",
  "studio-a11y.spec.ts",
  "gate.spec.ts",
  "studio-supabase.spec.ts",
  "publish.spec.ts",
  "canvas-editor.spec.ts",
];

// Tests run against the built site (`npm run build` first; `npm run e2e` does both).
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  outputDir: "results",
  // Software WebGL is slow, so each test gets room to load the model and scroll.
  timeout: 60_000,
  // The first page of a cold dev server can take longer than the default 5 seconds.
  expect: { timeout: 15_000 },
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
      testIgnore: IGNORED,
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: "phone",
      testIgnore: IGNORED,
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      // Loads the studio once: a cold dev server's first page can outlast a test's waits.
      name: "warm-up",
      testMatch: "warm-up.setup.ts",
      use: { baseURL: studio.baseURL },
    },
    ...supabaseProjects,
    {
      // The studio specs share one draft on one server, so they run one project at a time.
      name: "studio",
      testMatch: "studio.spec.ts",
      dependencies: [ON_SUPABASE ? "supabase-setup" : "warm-up"],
      use: { ...studio, viewport: { width: 1440, height: 900 } },
    },
    {
      name: "studio-phone",
      testMatch: "studio.spec.ts",
      dependencies: ["studio"],
      use: {
        ...studio,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      // Axe over every studio surface and a keyboard-only edit. Alone, like the other draft users.
      name: "studio-a11y",
      testMatch: "studio-a11y.spec.ts",
      dependencies: ["studio-phone"],
      use: { ...studio, viewport: { width: 1440, height: 900 } },
    },
    {
      // The canvas editor, by mouse and by keyboard. Alone, like the other draft users.
      name: "canvas-editor",
      testMatch: "canvas-editor.spec.ts",
      dependencies: ["studio-a11y"],
      use: { ...studio, viewport: { width: 1440, height: 900 } },
    },
    {
      // The phase 2 exit gate rebuilds the demo through the studio: slow, so it runs last and alone.
      name: "gate",
      testMatch: "gate.spec.ts",
      dependencies: ["canvas-editor"],
      use: { ...studio, viewport: { width: 1440, height: 900 } },
    },
    // The phase 4 exit gate (publish, export, form, rollback) needs the local Supabase stack.
    ...(ON_SUPABASE
      ? [
          {
            name: "publish",
            testMatch: "publish.spec.ts",
            dependencies: ["gate"],
            use: { ...studio, viewport: { width: 1440, height: 900 } },
          },
        ]
      : []),
  ],
  webServer: [
    {
      command: "node serve.ts",
      env: { PORT: String(port) },
      port,
      reuseExistingServer: !process.env.CI,
    },
    {
      // On Supabase the studio runs as built, served with the `_headers` the build wrote: its own
      // Content Security Policy applies, and a violation fails the test. On json-file it needs the
      // dev server's /api, so it runs unbuilt and has no policy.
      command: ON_SUPABASE
        ? "npm run build -w apps/studio && node e2e/serve.ts"
        : "npm run dev -w apps/studio",
      cwd: "..",
      env: {
        VITE_PREVIEW_ORIGIN: `http://127.0.0.1:${port}`,
        ...studioEnv,
        ...(ON_SUPABASE && {
          PORT: String(studioPort),
          E2E_SITE_DIR: path.resolve(import.meta.dirname, "../apps/studio/build/client"),
          E2E_SPA: "1",
        }),
      },
      url: `http://localhost:${studioPort}`,
      // Never reuse one: a studio you started would write the tests' drafts into your data.
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
