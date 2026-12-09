// `npm run e2e:export [-- --adapter=json-file|supabase]` (run `npm run build` first)
// Publishes the demo on a backend, exports it with `npm run export`, then runs the site specs
// (every page and scene viewpoint, plus export.spec.ts) against the export on a static server.
// json-file uses a data folder of its own; supabase needs the local stack and resets it after.
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { runnerImport } from "vite";
import { resetSupabase, rpcAsOwner } from "./supabase.ts";

const { values } = parseArgs({ options: { adapter: { type: "string", default: "json-file" } } });
const { adapter } = values;
if (!["json-file", "supabase"].includes(adapter)) {
  console.error("Usage: npm run e2e:export -- --adapter=json-file|supabase");
  process.exit(2);
}

const here = import.meta.dirname;
const SITE = "site_blank";
const OUT = path.join(here, "export");
const DATA = path.join(here, "results/export-data");
const template = JSON.parse(readFileSync(path.join(here, "../templates/demo.json"), "utf8")) as {
  site: object;
};
// The backends hold one site, `site_blank`, so the demo is published under that id.
const demo = { ...template, site: { ...template.site, id: SITE } };

if (adapter === "json-file") {
  rmSync(DATA, { recursive: true, force: true });
  const { module } = await runnerImport<typeof import("@site-builder/sdk/node")>(
    "@site-builder/sdk/node",
    { configFile: false, logLevel: "error" },
  );
  const blank = JSON.parse(
    readFileSync(path.join(here, "../templates/blank.json"), "utf8"),
  ) as object;
  const provider = module.createJsonFileProvider({ dir: DATA, documents: [blank] });
  const { etag } = await provider.getDraft(SITE);
  await provider.saveDraft(SITE, demo as Parameters<typeof provider.saveDraft>[1], etag);
  await provider.publish(SITE, "e2e export");
} else {
  await resetSupabase();
  const { etag } = (await rpcAsOwner("get_draft", { site_id: SITE })) as { etag: string };
  await rpcAsOwner("save_draft", { site_id: SITE, doc: demo, etag });
  await rpcAsOwner("publish", { site_id: SITE, note: "e2e export" });
}

const run = (command: string, args: string[], env: Record<string, string> = {}) =>
  spawnSync(command, args, {
    cwd: path.join(here, ".."),
    stdio: "inherit",
    env: { ...process.env, ...env },
  }).status ?? 1;

let status = run("npm", [
  "run",
  "export",
  "--",
  `--adapter=${adapter}`,
  `--site=${SITE}`,
  `--out=${OUT}`,
  ...(adapter === "json-file" ? [`--data=${DATA}`] : []),
]);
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
