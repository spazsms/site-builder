// `npm run lhci [-- <template-id>...]`: Lighthouse CI on the export of every starter template.
// Publishes each template on json-file, exports it, serves the export with e2e/serve.ts and audits
// every page 5 times on Lighthouse's mobile profile (4x CPU, 1.6 Mbps, 150 ms), asserting on the
// median. Needs Playwright's Chromium: `npx playwright install chromium` (or set CHROME_PATH).
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { canvasFixture } from "./canvas-fixture.ts";
import { serve } from "./serve.ts";
import { exportPublished, publishJsonFile, readTemplate, templateIds } from "./templates.ts";

const PORT = 3200;
const here = import.meta.dirname;

// Floors, from docs/phase-5.md "Decisions". Categories are scores from 0 to 1.
const median = { aggregationMethod: "median" } as const;
const assertions = {
  "largest-contentful-paint": ["error", { maxNumericValue: 2500, ...median }],
  "cumulative-layout-shift": ["error", { maxNumericValue: 0.1, ...median }],
  // The score alone let an eager three.js bundle through (0.91): it shows as blocking time.
  // It was 300 while the device probe made a WebGL context during hydration (a 40 to 330 ms stall on
  // about half of the loads, which looked like React's hydration). The probe now waits until a scene
  // is near, and every page measures 0 ms, so the limit is back at 200.
  "total-blocking-time": ["error", { maxNumericValue: 200, ...median }],
  "categories:performance": ["error", { minScore: 0.9, ...median }],
  "categories:accessibility": ["error", { minScore: 1, ...median }],
  "categories:best-practices": ["error", { minScore: 0.95, ...median }],
  "categories:seo": ["error", { minScore: 0.95, ...median }],
};

const chromePath = process.env.CHROME_PATH ?? chromium.executablePath();
if (!existsSync(chromePath)) {
  console.error(`No Chrome at ${chromePath}. Run: npx playwright install chromium`);
  process.exit(2);
}

const wanted = process.argv.slice(2);
// The canvas page with every item on it, beside the starter templates.
const CANVAS = "canvas-fixture";
const ids = wanted.length > 0 ? wanted : [...templateIds(), CANVAS];
let failed = false;
for (const id of ids) {
  const dir = path.join(here, "results/lhci", id);
  const site = path.join(dir, "site");
  // Reports pile up in a folder otherwise, and an old one would count in the median.
  rmSync(dir, { recursive: true, force: true });
  const canvas = id === CANVAS;
  if (canvas) {
    await publishJsonFile(
      "blank",
      path.join(dir, "data"),
      (doc) => ({ ...canvasFixture(), site: doc.site }) as unknown as typeof doc,
    );
  } else await publishJsonFile(id, path.join(dir, "data"));
  if (exportPublished("json-file", site, path.join(dir, "data")) !== 0) process.exit(1);

  const config = {
    ci: {
      collect: {
        url: (canvas ? [{ path: "/" }] : readTemplate(id).pages).map(
          (page) => `http://127.0.0.1:${PORT}${page.path}`,
        ),
        numberOfRuns: 5,
        chromePath,
        settings: {
          // Software WebGL, so the 3D scenes render on a runner with no graphics card.
          chromeFlags:
            "--no-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader",
        },
      },
      assert: {
        // The fixture puts a 3D object on the first screen, which software WebGL draws on the
        // main thread: only its layout and accessibility are held to the floors.
        assertions: canvas
          ? {
              "cumulative-layout-shift": assertions["cumulative-layout-shift"],
              "categories:accessibility": assertions["categories:accessibility"],
            }
          : assertions,
      },
      upload: { target: "filesystem", outputDir: path.join(dir, "reports") },
    },
  };
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "lighthouserc.json");
  writeFileSync(file, JSON.stringify(config, null, 2));

  process.stdout.write(`\n== lhci: ${id} ==\n`);
  const server = serve(PORT, site);
  try {
    // Not spawnSync: it would block the event loop that serves the pages.
    const lhci = spawn("npx", ["lhci", "autorun", `--config=${file}`], {
      stdio: "inherit",
      cwd: dir,
    });
    const status = await new Promise((resolve) => lhci.on("close", resolve));
    if (status !== 0) failed = true;
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
process.exit(failed ? 1 : 0);
