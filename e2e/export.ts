// `npm run e2e:export [-- --adapter=json-file|supabase]` (run `npm run build` first)
// Publishes the demo on a backend, exports it with `npm run export`, then runs the site specs
// (every page and scene viewpoint, plus export.spec.ts) against the export on a static server.
// json-file uses a data folder of its own; supabase needs the local stack and resets it after.
import path from "node:path";
import { parseArgs } from "node:util";
import { exportPublished, publishJsonFile, readTemplate, run, SITE } from "./templates.ts";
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
  await publishJsonFile("demo", DATA);
} else {
  const demo = readTemplate("demo");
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
