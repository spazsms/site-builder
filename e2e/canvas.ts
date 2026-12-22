// `npm run e2e:canvas` (run `npm run build` first)
// Publishes the canvas fixture on the json-file backend, exports it, and runs canvas.spec.ts against
// the export at five widths. Then the same page with every text twice as long.
import path from "node:path";
import { canvasFixture } from "./canvas-fixture.ts";
import { objectsFixture } from "./objects-fixture.ts";
import { templatesFixture } from "./templates-fixture.ts";
import { exportPublished, publishJsonFile, run } from "./templates.ts";

const here = import.meta.dirname;
let status = 0;
for (const twice of [false, true]) {
  if (status !== 0) break;
  const name = twice ? "canvas-twice" : "canvas";
  const data = path.join(here, "results", `${name}-data`);
  // Not under results/: Playwright empties that folder when it starts.
  const out = path.join(here, `export-${name}`);
  await publishJsonFile(
    "blank",
    data,
    (doc) => ({ ...canvasFixture({ twice }), site: doc.site }) as unknown as typeof doc,
  );
  status = exportPublished("json-file", out, data);
  if (status === 0) {
    status = run(
      "npx",
      ["playwright", "test", "-c", "e2e", "--project=desktop", "e2e/canvas.spec.ts"],
      { E2E_SITE_DIR: out, E2E_CANVAS: twice ? "twice" : "1" },
    );
  }
}
// The 3D items, on a page of their own.
if (status === 0) {
  const data = path.join(here, "results/objects-data");
  const out = path.join(here, "export-canvas-objects");
  await publishJsonFile(
    "blank",
    data,
    (doc) => ({ ...objectsFixture(), site: doc.site }) as unknown as typeof doc,
  );
  status = exportPublished("json-file", out, data);
  if (status === 0) {
    status = run(
      "npx",
      ["playwright", "test", "-c", "e2e", "--project=desktop", "e2e/objects.spec.ts"],
      { E2E_SITE_DIR: out, E2E_CANVAS: "objects" },
    );
  }
}
// The studio's library templates, one per page.
if (status === 0) {
  const data = path.join(here, "results/templates-data");
  const out = path.join(here, "export-canvas-templates");
  const fixture = await templatesFixture();
  await publishJsonFile(
    "blank",
    data,
    (doc) => ({ ...fixture, site: doc.site }) as unknown as typeof doc,
  );
  status = exportPublished("json-file", out, data);
  if (status === 0) {
    status = run(
      "npx",
      ["playwright", "test", "-c", "e2e", "--project=desktop", "e2e/canvas-templates.spec.ts"],
      { E2E_SITE_DIR: out, E2E_CANVAS: "templates" },
    );
  }
}
process.exit(status);
