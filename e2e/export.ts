// `npm run e2e:export [-- --adapter=json-file|supabase]` (run `npm run build` first)
// Publishes the demo (plus a draft shape, see export.spec.ts) on a backend, exports it with
// `npm run export`, then runs the site specs (every page and scene viewpoint, plus export.spec.ts)
// against the export on a static server, then
// the same demo with markup in every text prop (hostile.spec.ts), then each other starter template
// under the specs that work for any template (json-file only).
// json-file uses a data folder of its own; supabase needs the local stack and resets it after.
import path from "node:path";
import { parseArgs } from "node:util";
import { withHostileText } from "../packages/schema/testing/hostile.ts";
import {
  exportPublished,
  publishJsonFile,
  readTemplate,
  run,
  SITE,
  templateIds,
  withDraft,
} from "./templates.ts";
import { resetSupabase, rpcAsOwner } from "./supabase.ts";

const { values } = parseArgs({ options: { adapter: { type: "string", default: "json-file" } } });
const { adapter } = values;
if (!["json-file", "supabase"].includes(adapter)) {
  console.error("Usage: npm run e2e:export -- --adapter=json-file|supabase");
  process.exit(2);
}

const here = import.meta.dirname;
const OUT = path.join(here, "export");
const DATA = path.join(here, "results/export-data");

if (adapter === "json-file") {
  await publishJsonFile("demo", DATA, withDraft);
} else {
  const demo = withDraft(readTemplate("demo"));
  await resetSupabase();
  const { etag } = (await rpcAsOwner("get_draft", { site_id: SITE })) as { etag: string };
  await rpcAsOwner("save_draft", { site_id: SITE, doc: demo, etag });
  await rpcAsOwner("publish", { site_id: SITE, note: "e2e export" });
}

let status = exportPublished(adapter, OUT, adapter === "json-file" ? DATA : undefined);
if (status === 0) {
  status = run("npx", ["playwright", "test", "-c", "e2e", "--project=desktop", "--project=phone"], {
    E2E_SITE_DIR: OUT,
  });
}
if (status === 0) {
  // The same demo with markup in every text prop: it must show as plain text and run nothing.
  const HOSTILE_DATA = path.join(here, "hostile-data");
  // Not under results/: Playwright empties that folder when it starts.
  const HOSTILE_OUT = path.join(here, "hostile-export");
  await publishJsonFile("demo", HOSTILE_DATA, withHostileText);
  status = exportPublished("json-file", HOSTILE_OUT, HOSTILE_DATA);
  if (status === 0) {
    status = run(
      "npx",
      ["playwright", "test", "-c", "e2e", "--project=desktop", "e2e/hostile.spec.ts"],
      {
        E2E_SITE_DIR: HOSTILE_OUT,
        E2E_HOSTILE: "1",
      },
    );
  }
}
// Every other starter template: its export under the specs that work for any template (its pages
// and scenes come from `E2E_TEMPLATE`): accessibility, viewpoints, and the export's files and policy.
for (const id of templateIds().filter((template) => template !== "demo")) {
  if (status !== 0 || adapter !== "json-file") break;
  const data = path.join(here, "results", `export-data-${id}`);
  const out = path.join(here, `export-${id}`);
  await publishJsonFile(id, data);
  status = exportPublished(adapter, out, data);
  if (status === 0) {
    status = run(
      "npx",
      [
        "playwright",
        "test",
        "-c",
        "e2e",
        "--project=desktop",
        "--project=phone",
        "e2e/a11y.spec.ts",
        "e2e/viewpoints.spec.ts",
        "e2e/export.spec.ts",
      ],
      { E2E_SITE_DIR: out, E2E_TEMPLATE: id },
    );
  }
}
if (adapter === "supabase") {
  // The tests took minutes, so the first request's pooled connection may have been closed by the
  // server ("other side closed"): a new attempt opens a new one. Cleanup must not fail the run.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await resetSupabase();
      break;
    } catch (error) {
      if (attempt === 3) console.error("Could not reset local Supabase afterwards:", error);
    }
  }
}
process.exit(status);
